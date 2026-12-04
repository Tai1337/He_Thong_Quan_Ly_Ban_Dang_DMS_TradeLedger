"""
DMS-NPP TradeLedger — External VRP Optimization Engine (Google OR-Tools)
-----------------------------------------------------------------------
Standalone Operations Research microservice solving:
  1. Single-vehicle TSP (/solve/tsp) — optimal stop sequence for 1 delivery trip
  2. Multi-vehicle CVRP / VRPTW (/solve/cvrp) — auto-clustering orders across
     multiple trucks respecting hard weight capacity (maxWeightKg), optional
     delivery time windows, and service times.

Uses Google OR-Tools C++ RoutingModel:
  - First solution strategy: PATH_CHEAPEST_ARC / PARALLEL_CHEAPEST_INSERTION
  - Local search metaheuristic: GUIDED_LOCAL_SEARCH
"""

from __future__ import annotations

import math
import time
from typing import List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import ortools
from ortools.constraint_solver import pywrapcp, routing_enums_pb2

app = FastAPI(
    title="DMS-NPP VRP Optimization Engine",
    description="External Operations Research routing engine powered by Google OR-Tools (TSP / CVRP / VRPTW)",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# Pydantic Schemas
# ============================================================


class Coordinate(BaseModel):
    lat: float
    lng: float


class StopOrderInput(BaseModel):
    id: str
    orderCode: Optional[str] = None
    lat: float
    lng: float
    weightKg: float = Field(default=0.0, ge=0.0)
    serviceTimeMin: int = Field(default=10, ge=0, le=240)
    timeWindowStartMin: Optional[int] = Field(default=None, ge=0, le=1440)
    timeWindowEndMin: Optional[int] = Field(default=None, ge=0, le=1440)


class VehicleInput(BaseModel):
    id: str
    label: Optional[str] = None
    driverId: Optional[str] = None
    driverName: Optional[str] = None
    licensePlate: Optional[str] = None
    maxWeightKg: float = Field(default=1500.0, gt=0.0)
    maxDurationMin: int = Field(default=480, gt=0, le=1440)


class TspRequest(BaseModel):
    depot: Coordinate
    orders: List[StopOrderInput]
    roundTrip: bool = True
    departureOffsetMin: int = Field(default=480, ge=0, le=1440)  # default 08:00
    distanceMatrixM: Optional[List[List[float]]] = None
    durationMatrixSec: Optional[List[List[float]]] = None
    timeLimitSec: int = Field(default=2, ge=1, le=10)


class CvrpRequest(BaseModel):
    depot: Coordinate
    vehicles: List[VehicleInput]
    orders: List[StopOrderInput]
    roundTrip: bool = True
    departureOffsetMin: int = Field(default=480, ge=0, le=1440)  # default 08:00
    distanceMatrixM: Optional[List[List[float]]] = None
    durationMatrixSec: Optional[List[List[float]]] = None
    timeLimitSec: int = Field(default=3, ge=1, le=15)


# ============================================================
# Geo & Matrix Helpers
# ============================================================

ROAD_CIRCUITY_FACTOR = 1.32
AVERAGE_CITY_SPEED_KMH = 30.0


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = (
        math.sin(dphi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    )
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def build_matrices(
    depot: Coordinate,
    orders: List[StopOrderInput],
    distance_matrix_m: Optional[List[List[float]]],
    duration_matrix_sec: Optional[List[List[float]]],
):
    """
    Returns integer (distance_m, duration_sec) NxN matrices where index 0 = depot,
    indices 1..N-1 = orders. Uses OSRM matrix if provided and valid, otherwise
    computes Haversine * road circuity factor fallback.
    """
    n = 1 + len(orders)
    points = [(depot.lat, depot.lng)] + [(o.lat, o.lng) for o in orders]

    def is_valid_matrix(m: Optional[List[List[float]]]) -> bool:
        if not m or len(m) != n:
            return False
        return all(isinstance(row, list) and len(row) == n for row in m)

    if is_valid_matrix(distance_matrix_m) and is_valid_matrix(duration_matrix_sec):
        dist = [
            [int(round(max(0.0, float(val if val is not None else 0.0)))) for val in row]
            for row in distance_matrix_m  # type: ignore[union-attr]
        ]
        dur = [
            [int(round(max(0.0, float(val if val is not None else 0.0)))) for val in row]
            for row in duration_matrix_sec  # type: ignore[union-attr]
        ]
        matrix_source = "osrm"
    else:
        dist = [[0] * n for _ in range(n)]
        dur = [[0] * n for _ in range(n)]
        speed_mps = (AVERAGE_CITY_SPEED_KMH * 1000.0) / 3600.0
        for i in range(n):
            for j in range(n):
                if i == j:
                    continue
                d = haversine_m(points[i][0], points[i][1], points[j][0], points[j][1]) * ROAD_CIRCUITY_FACTOR
                dist[i][j] = int(round(d))
                dur[i][j] = int(round(d / speed_mps))
        matrix_source = "haversine_fallback"

    return dist, dur, matrix_source


def evaluate_sequence(
    order_indices: List[int],
    dist_m: List[List[int]],
    dur_sec: List[List[int]],
    round_trip: bool,
):
    """Computes total distance (m) & travel duration (sec) for a given 1-based order sequence."""
    if not order_indices:
        return 0, 0
    total_d = 0
    total_t = 0
    prev = 0
    for idx in order_indices:
        total_d += dist_m[prev][idx]
        total_t += dur_sec[prev][idx]
        prev = idx
    if round_trip:
        total_d += dist_m[prev][0]
        total_t += dur_sec[prev][0]
    return total_d, total_t


def build_open_route_matrices(dist_m: List[List[int]], dur_sec: List[List[int]]):
    """
    For open-ended trips (roundTrip=False), add a virtual end node at index N
    with 0 cost from any stop to the virtual end node so OR-Tools ends at the
    best final customer instead of forcing return to depot.
    """
    n = len(dist_m)
    new_dist = [row + [0] for row in dist_m] + [[0] * (n + 1)]
    new_dur = [row + [0] for row in dur_sec] + [[0] * (n + 1)]
    return new_dist, new_dur, n


# ============================================================
# Endpoints
# ============================================================


@app.get("/health")
def health():
    return {
        "status": "ok",
        "engine": "google-ortools",
        "engineVersion": getattr(ortools, "__version__", "unknown"),
        "capabilities": ["TSP", "CVRP", "VRPTW"],
    }


@app.post("/solve/tsp")
def solve_tsp(req: TspRequest):
    started_at = time.perf_counter()

    if len(req.orders) == 0:
        raise HTTPException(status_code=400, detail="Cần ít nhất 1 đơn hàng để tối ưu tuyến.")

    dist_m, dur_sec, matrix_source = build_matrices(
        req.depot, req.orders, req.distanceMatrixM, req.durationMatrixSec
    )

    original_indices = list(range(1, len(req.orders) + 1))
    before_dist_m, before_dur_sec = evaluate_sequence(
        original_indices, dist_m, dur_sec, req.roundTrip
    )

    if len(req.orders) == 1:
        order = req.orders[0]
        travel_min = int(round(dur_sec[0][1] / 60.0))
        return {
            "engine": "google-ortools",
            "engineVersion": getattr(ortools, "__version__", "unknown"),
            "algorithm": "SINGLE_STOP",
            "matrixSource": matrix_source,
            "solveTimeMs": int(round((time.perf_counter() - started_at) * 1000)),
            "roundTrip": req.roundTrip,
            "before": {
                "totalDistanceKm": round(before_dist_m / 1000.0, 2),
                "totalDurationMin": int(round(before_dur_sec / 60.0)) + order.serviceTimeMin,
                "orderIds": [order.id],
            },
            "after": {
                "totalDistanceKm": round(before_dist_m / 1000.0, 2),
                "totalDurationMin": int(round(before_dur_sec / 60.0)) + order.serviceTimeMin,
                "orderIds": [order.id],
                "stops": [
                    {
                        "orderId": order.id,
                        "orderCode": order.orderCode,
                        "stopSequence": 1,
                        "distanceFromPrevKm": round(dist_m[0][1] / 1000.0, 2),
                        "durationFromPrevMin": travel_min,
                        "arrivalOffsetMin": req.departureOffsetMin + travel_min,
                        "serviceTimeMin": order.serviceTimeMin,
                    }
                ],
            },
            "savings": {
                "distanceKm": 0.0,
                "durationMin": 0,
                "distancePercent": 0.0,
            },
        }

    if req.roundTrip:
        work_dist = dist_m
        work_dur = dur_sec
        manager = pywrapcp.RoutingIndexManager(len(work_dist), 1, 0)
    else:
        work_dist, work_dur, virtual_end = build_open_route_matrices(dist_m, dur_sec)
        manager = pywrapcp.RoutingIndexManager(len(work_dist), 1, [0], [virtual_end])

    routing = pywrapcp.RoutingModel(manager)

    def distance_callback(from_index: int, to_index: int) -> int:
        from_node = manager.IndexToNode(from_index)
        to_node = manager.IndexToNode(to_index)
        return work_dist[from_node][to_node]

    transit_cb_idx = routing.RegisterTransitCallback(distance_callback)
    routing.SetArcCostEvaluatorOfAllVehicles(transit_cb_idx)

    search_params = pywrapcp.DefaultRoutingSearchParameters()
    search_params.first_solution_strategy = (
        routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    )
    search_params.local_search_metaheuristic = (
        routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    )
    search_params.time_limit.FromSeconds(req.timeLimitSec)

    solution = routing.SolveWithParameters(search_params)
    if solution is None:
        raise HTTPException(status_code=422, detail="Google OR-Tools không tìm được lời giải tối ưu cho tuyến này.")

    opt_indices: List[int] = []
    index = routing.Start(0)
    while not routing.IsEnd(index):
        node = manager.IndexToNode(index)
        if 1 <= node <= len(req.orders):
            opt_indices.append(node)
        index = solution.Value(routing.NextVar(index))

    after_dist_m, after_dur_sec = evaluate_sequence(
        opt_indices, dist_m, dur_sec, req.roundTrip
    )

    total_service_min = sum(o.serviceTimeMin for o in req.orders)
    stops = []
    prev_node = 0
    current_offset_min = req.departureOffsetMin

    for seq, node in enumerate(opt_indices, start=1):
        order = req.orders[node - 1]
        leg_dist_km = round(dist_m[prev_node][node] / 1000.0, 2)
        leg_dur_min = int(round(dur_sec[prev_node][node] / 60.0))
        current_offset_min += leg_dur_min
        stops.append(
            {
                "orderId": order.id,
                "orderCode": order.orderCode,
                "stopSequence": seq,
                "distanceFromPrevKm": leg_dist_km,
                "durationFromPrevMin": leg_dur_min,
                "arrivalOffsetMin": current_offset_min,
                "serviceTimeMin": order.serviceTimeMin,
            }
        )
        current_offset_min += order.serviceTimeMin
        prev_node = node

    return_leg_km = round(dist_m[prev_node][0] / 1000.0, 2) if req.roundTrip else 0.0
    before_km = round(before_dist_m / 1000.0, 2)
    after_km = round(after_dist_m / 1000.0, 2)
    saved_km = round(max(0.0, before_km - after_km), 2)
    saved_pct = round((saved_km / before_km) * 100.0, 1) if before_km > 0 else 0.0
    before_min = int(round(before_dur_sec / 60.0)) + total_service_min
    after_min = int(round(after_dur_sec / 60.0)) + total_service_min

    return {
        "engine": "google-ortools",
        "engineVersion": getattr(ortools, "__version__", "unknown"),
        "algorithm": "PATH_CHEAPEST_ARC + GUIDED_LOCAL_SEARCH",
        "matrixSource": matrix_source,
        "solveTimeMs": int(round((time.perf_counter() - started_at) * 1000)),
        "roundTrip": req.roundTrip,
        "returnLegKm": return_leg_km,
        "before": {
            "totalDistanceKm": before_km,
            "totalDurationMin": before_min,
            "orderIds": [req.orders[i - 1].id for i in original_indices],
        },
        "after": {
            "totalDistanceKm": after_km,
            "totalDurationMin": after_min,
            "orderIds": [req.orders[i - 1].id for i in opt_indices],
            "stops": stops,
        },
        "savings": {
            "distanceKm": saved_km,
            "durationMin": max(0, before_min - after_min),
            "distancePercent": saved_pct,
        },
    }


@app.post("/solve/cvrp")
def solve_cvrp(req: CvrpRequest):
    started_at = time.perf_counter()

    if len(req.orders) == 0:
        raise HTTPException(status_code=400, detail="Cần ít nhất 1 đơn hàng để điều phối.")
    if len(req.vehicles) == 0:
        raise HTTPException(status_code=400, detail="Cần ít nhất 1 xe để điều phối.")

    dist_m, dur_sec, matrix_source = build_matrices(
        req.depot, req.orders, req.distanceMatrixM, req.durationMatrixSec
    )

    num_orders = len(req.orders)
    num_vehicles = len(req.vehicles)

    # Naive baseline distance (sequential packing without geo optimization) for comparison
    naive_dist_m = 0
    cur_bucket: List[int] = []
    cur_weight = 0.0
    veh_idx = 0
    for idx, order in enumerate(req.orders, start=1):
        cap = req.vehicles[min(veh_idx, num_vehicles - 1)].maxWeightKg
        if cur_bucket and cur_weight + order.weightKg > cap and veh_idx + 1 < num_vehicles:
            d, _ = evaluate_sequence(cur_bucket, dist_m, dur_sec, req.roundTrip)
            naive_dist_m += d
            veh_idx += 1
            cur_bucket = [idx]
            cur_weight = order.weightKg
        else:
            cur_bucket.append(idx)
            cur_weight += order.weightKg
    if cur_bucket:
        d, _ = evaluate_sequence(cur_bucket, dist_m, dur_sec, req.roundTrip)
        naive_dist_m += d

    if req.roundTrip:
        work_dist = dist_m
        work_dur = dur_sec
        manager = pywrapcp.RoutingIndexManager(len(work_dist), num_vehicles, 0)
    else:
        work_dist, work_dur, virtual_end = build_open_route_matrices(dist_m, dur_sec)
        starts = [0] * num_vehicles
        ends = [virtual_end] * num_vehicles
        manager = pywrapcp.RoutingIndexManager(len(work_dist), num_vehicles, starts, ends)

    routing = pywrapcp.RoutingModel(manager)

    # 1. Distance cost callback
    def distance_callback(from_index: int, to_index: int) -> int:
        from_node = manager.IndexToNode(from_index)
        to_node = manager.IndexToNode(to_index)
        return work_dist[from_node][to_node]

    dist_cb_idx = routing.RegisterTransitCallback(distance_callback)
    routing.SetArcCostEvaluatorOfAllVehicles(dist_cb_idx)

    # Encourage slightly fewer unnecessary vehicles when a compact route fits cleanly
    fixed_vehicle_cost = 2500  # ~2.5 km equivalent overhead per extra truck dispatched
    for v_idx in range(num_vehicles):
        routing.SetFixedCostOfVehicle(fixed_vehicle_cost, v_idx)

    # 2. Hard Weight Capacity Constraint (scaled x10 to preserve 0.1 kg precision)
    WEIGHT_SCALE = 10
    demands = [0] + [int(round(o.weightKg * WEIGHT_SCALE)) for o in req.orders]
    if not req.roundTrip:
        demands.append(0)

    def demand_callback(from_index: int) -> int:
        return demands[manager.IndexToNode(from_index)]

    demand_cb_idx = routing.RegisterUnaryTransitCallback(demand_callback)
    vehicle_capacities = [int(round(v.maxWeightKg * WEIGHT_SCALE)) for v in req.vehicles]
    routing.AddDimensionWithVehicleCapacity(
        demand_cb_idx,
        0,  # null capacity slack
        vehicle_capacities,
        True,  # start cumul to zero
        "Capacity",
    )

    # 3. Time & Service Duration Dimension (with optional VRPTW time windows)
    has_time_windows = any(
        o.timeWindowStartMin is not None or o.timeWindowEndMin is not None
        for o in req.orders
    )
    service_mins = [0] + [o.serviceTimeMin for o in req.orders]
    if not req.roundTrip:
        service_mins.append(0)

    def time_callback(from_index: int, to_index: int) -> int:
        from_node = manager.IndexToNode(from_index)
        to_node = manager.IndexToNode(to_index)
        travel_min = int(round(work_dur[from_node][to_node] / 60.0))
        return service_mins[from_node] + travel_min

    time_cb_idx = routing.RegisterTransitCallback(time_callback)
    max_horizon = max(1440, req.departureOffsetMin + max(v.maxDurationMin for v in req.vehicles))
    routing.AddDimension(
        time_cb_idx,
        60 if has_time_windows else 0,  # waiting slack
        max_horizon,
        False,
        "Time",
    )
    time_dimension = routing.GetDimensionOrDie("Time")

    for v_idx, v in enumerate(req.vehicles):
        start_idx = routing.Start(v_idx)
        end_idx = routing.End(v_idx)
        time_dimension.CumulVar(start_idx).SetRange(
            req.departureOffsetMin, req.departureOffsetMin
        )
        time_dimension.CumulVar(end_idx).SetRange(
            req.departureOffsetMin,
            min(max_horizon, req.departureOffsetMin + v.maxDurationMin),
        )

    if has_time_windows:
        for order_node, order in enumerate(req.orders, start=1):
            idx = manager.NodeToIndex(order_node)
            tw_start = (
                order.timeWindowStartMin
                if order.timeWindowStartMin is not None
                else req.departureOffsetMin
            )
            tw_end = (
                order.timeWindowEndMin
                if order.timeWindowEndMin is not None
                else max_horizon
            )
            if tw_end >= tw_start:
                time_dimension.CumulVar(idx).SetRange(tw_start, tw_end)

    # 4. Allow dropping unfeasible orders with high penalty so solver NEVER fails silently
    drop_penalty = 10_000_000
    for order_node in range(1, num_orders + 1):
        routing.AddDisjunction([manager.NodeToIndex(order_node)], drop_penalty)

    search_params = pywrapcp.DefaultRoutingSearchParameters()
    search_params.first_solution_strategy = (
        routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    )
    search_params.local_search_metaheuristic = (
        routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    )
    search_params.time_limit.FromSeconds(req.timeLimitSec)

    solution = routing.SolveWithParameters(search_params)
    if solution is None:
        raise HTTPException(
            status_code=422,
            detail="Google OR-Tools không tìm được phương án điều phối hợp lệ. Vui lòng tăng tải trọng hoặc số lượng xe.",
        )

    routes = []
    assigned_order_ids = set()
    total_opt_dist_m = 0
    total_opt_dur_min = 0

    for v_idx, vehicle in enumerate(req.vehicles):
        index = routing.Start(v_idx)
        route_nodes: List[int] = []
        while not routing.IsEnd(index):
            node = manager.IndexToNode(index)
            if 1 <= node <= num_orders:
                route_nodes.append(node)
            index = solution.Value(routing.NextVar(index))

        if not route_nodes:
            continue

        r_dist_m, r_dur_sec = evaluate_sequence(
            route_nodes, dist_m, dur_sec, req.roundTrip
        )
        route_weight_kg = round(sum(req.orders[n - 1].weightKg for n in route_nodes), 1)
        route_service_min = sum(req.orders[n - 1].serviceTimeMin for n in route_nodes)
        route_dur_min = int(round(r_dur_sec / 60.0)) + route_service_min

        stops = []
        prev_node = 0
        curr_offset = req.departureOffsetMin
        for seq, node in enumerate(route_nodes, start=1):
            order = req.orders[node - 1]
            assigned_order_ids.add(order.id)
            leg_km = round(dist_m[prev_node][node] / 1000.0, 2)
            leg_min = int(round(dur_sec[prev_node][node] / 60.0))
            curr_offset += leg_min
            stops.append(
                {
                    "orderId": order.id,
                    "orderCode": order.orderCode,
                    "stopSequence": seq,
                    "weightKg": round(order.weightKg, 1),
                    "lat": order.lat,
                    "lng": order.lng,
                    "distanceFromPrevKm": leg_km,
                    "durationFromPrevMin": leg_min,
                    "arrivalOffsetMin": curr_offset,
                    "serviceTimeMin": order.serviceTimeMin,
                }
            )
            curr_offset += order.serviceTimeMin
            prev_node = node

        total_opt_dist_m += r_dist_m
        total_opt_dur_min += route_dur_min

        routes.append(
            {
                "vehicleId": vehicle.id,
                "label": vehicle.label or vehicle.licensePlate or f"Xe #{v_idx + 1}",
                "driverId": vehicle.driverId,
                "driverName": vehicle.driverName,
                "licensePlate": vehicle.licensePlate,
                "maxWeightKg": round(vehicle.maxWeightKg, 1),
                "totalWeightKg": route_weight_kg,
                "loadPercent": round((route_weight_kg / vehicle.maxWeightKg) * 100.0, 1)
                if vehicle.maxWeightKg > 0
                else 0.0,
                "totalDistanceKm": round(r_dist_m / 1000.0, 2),
                "totalDurationMin": route_dur_min,
                "ordersCount": len(stops),
                "stops": stops,
            }
        )

    unassigned = [
        {
            "orderId": o.id,
            "orderCode": o.orderCode,
            "weightKg": round(o.weightKg, 1),
            "reason": "Vượt tải trọng xe hoặc khung thời gian cho phép",
        }
        for o in req.orders
        if o.id not in assigned_order_ids
    ]

    before_km = round(naive_dist_m / 1000.0, 2)
    after_km = round(total_opt_dist_m / 1000.0, 2)
    saved_km = round(max(0.0, before_km - after_km), 2)
    saved_pct = round((saved_km / before_km) * 100.0, 1) if before_km > 0 else 0.0

    return {
        "engine": "google-ortools",
        "engineVersion": getattr(ortools, "__version__", "unknown"),
        "algorithm": "CVRP (PATH_CHEAPEST_ARC + GUIDED_LOCAL_SEARCH)"
        if not has_time_windows
        else "VRPTW (PATH_CHEAPEST_ARC + GUIDED_LOCAL_SEARCH)",
        "matrixSource": matrix_source,
        "solveTimeMs": int(round((time.perf_counter() - started_at) * 1000)),
        "roundTrip": req.roundTrip,
        "routes": routes,
        "unassignedOrders": unassigned,
        "summary": {
            "totalOrdersInput": num_orders,
            "totalOrdersAssigned": len(assigned_order_ids),
            "totalOrdersUnassigned": len(unassigned),
            "totalVehiclesAvailable": num_vehicles,
            "totalVehiclesUsed": len(routes),
            "totalDistanceKm": after_km,
            "totalDurationMin": total_opt_dur_min,
            "baselineDistanceKm": before_km,
            "savedDistanceKm": saved_km,
            "savedDistancePercent": saved_pct,
        },
    }

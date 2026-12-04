# DMS-NPP VRP Optimization Engine (Google OR-Tools)

Microservice giải bài toán tối ưu tuyến đường (**TSP / CVRP / VRPTW**) độc lập, tách rời khỏi NestJS Backend.

## Cài đặt & Chạy local (Windows PowerShell)

```powershell
cd vrp-engine
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\uvicorn main:app --host 0.0.0.0 --port 8001 --reload
```

## Endpoints

- `GET /health` — Kiểm tra trạng thái & phiên bản Google OR-Tools
- `POST /solve/tsp` — Tối ưu thứ tự giao hàng cho 1 chuyến xe
- `POST /solve/cvrp` — Gom cụm đơn & chia tuyến tự động cho nhiều xe theo tải trọng (`maxWeightKg`) và khung giờ (`VRPTW`)

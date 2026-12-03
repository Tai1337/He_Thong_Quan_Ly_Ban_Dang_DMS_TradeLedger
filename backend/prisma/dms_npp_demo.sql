-- MySQL dump 10.13  Distrib 8.4.9, for Win64 (x86_64)
--
-- Host: localhost    Database: dms_npp
-- ------------------------------------------------------
-- Server version	8.4.9

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `customer_accounts`
--

DROP TABLE IF EXISTS `customer_accounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_accounts` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `phone` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `full_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `account_type` enum('CONSUMER','STORE') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'CONSUMER',
  `store_name` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `address` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` tinyint(1) NOT NULL DEFAULT '1',
  `retailer_id` bigint DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `customer_accounts_phone_key` (`phone`),
  KEY `customer_accounts_retailer_id_fkey` (`retailer_id`),
  CONSTRAINT `customer_accounts_retailer_id_fkey` FOREIGN KEY (`retailer_id`) REFERENCES `retailers` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_accounts`
--

LOCK TABLES `customer_accounts` WRITE;
/*!40000 ALTER TABLE `customer_accounts` DISABLE KEYS */;
INSERT INTO `customer_accounts` VALUES (1,'0378113717','$2b$10$1Ouc72b6mSvx1NS/8ECw/e.6NgNtwtCJ6Z8t088V1/9u3QuPSTjqW','Nguyễn Văn A','CONSUMER',NULL,'VN',NULL,1,14,'2026-12-01 14:46:06.799','2026-12-01 14:46:06.799');
/*!40000 ALTER TABLE `customer_accounts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `delivery_trips`
--

DROP TABLE IF EXISTS `delivery_trips`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `delivery_trips` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `trip_code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `trip_type` enum('INBOUND','OUTBOUND') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'OUTBOUND',
  `distributor_id` bigint NOT NULL,
  `warehouse_id` bigint NOT NULL,
  `driver_id` bigint DEFAULT NULL,
  `supplier_id` bigint DEFAULT NULL,
  `expected_delivery_date` date DEFAULT NULL,
  `license_plate` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `max_weight_kg` decimal(10,2) NOT NULL DEFAULT '1500.00',
  `current_weight_kg` decimal(10,2) NOT NULL DEFAULT '0.00',
  `departure_time` datetime(3) DEFAULT NULL,
  `completed_time` datetime(3) DEFAULT NULL,
  `closed_time` datetime(3) DEFAULT NULL,
  `closed_by` bigint DEFAULT NULL,
  `total_cod_collected` decimal(14,2) DEFAULT '0.00',
  `cod_handed_over` decimal(14,2) DEFAULT '0.00',
  `close_notes` text COLLATE utf8mb4_unicode_ci,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `status` enum('WAITING_CONFIRM','WAITING_SHIP','SHIPPING','COMPLETED','CLOSED','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'WAITING_CONFIRM',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `delivery_trips_trip_code_key` (`trip_code`),
  KEY `delivery_trips_distributor_id_status_idx` (`distributor_id`,`status`),
  KEY `delivery_trips_warehouse_id_expected_delivery_date_idx` (`warehouse_id`,`expected_delivery_date`),
  KEY `delivery_trips_driver_id_fkey` (`driver_id`),
  KEY `delivery_trips_supplier_id_fkey` (`supplier_id`),
  CONSTRAINT `delivery_trips_distributor_id_fkey` FOREIGN KEY (`distributor_id`) REFERENCES `distributors` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `delivery_trips_driver_id_fkey` FOREIGN KEY (`driver_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `delivery_trips_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `delivery_trips_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `delivery_trips`
--

LOCK TABLES `delivery_trips` WRITE;
/*!40000 ALTER TABLE `delivery_trips` DISABLE KEYS */;
INSERT INTO `delivery_trips` VALUES (1,'TRIP-20260909-001','OUTBOUND',1,1,5,NULL,NULL,NULL,1500.00,0.00,'2026-11-25 20:33:07.358','2026-11-25 20:33:13.525','2026-11-25 20:33:40.907',NULL,5313666.65,5313666.65,'Đã hoàn tất bàn giao hàng rớt nhập kho và quyết toán tiền COD đóng chuyến.',NULL,'CLOSED','2026-11-25 19:58:02.381','2026-11-25 20:33:40.909'),(2,'TRIP-20260909-002','OUTBOUND',1,1,6,NULL,NULL,NULL,1500.00,0.00,'2026-11-25 20:31:26.233','2026-11-25 20:31:30.955','2026-11-25 20:47:37.425',1,0.00,120000.00,'Thủ kho đã nhận lại hàng rớt; thủ quỹ đã thu tiền COD.',NULL,'CLOSED','2026-11-25 19:58:02.388','2026-11-25 20:47:37.427'),(3,'TRIP-20261125-6045','OUTBOUND',1,1,6,NULL,'2026-11-25','59C 231312',5000.00,100.00,'2026-11-25 20:37:07.289','2026-11-25 20:37:41.729','2026-11-25 20:37:48.325',1,1076399.98,1076400.00,'Thủ kho đã nhận lại hàng rớt; thủ quỹ đã thu tiền COD.',NULL,'CLOSED','2026-11-25 20:34:56.912','2026-11-25 20:37:48.326'),(4,'TRIP-20261125-7900','OUTBOUND',1,1,6,NULL,'2026-11-25','59C 231312',5000.00,120.00,'2026-12-01 06:03:24.275','2026-12-01 06:03:41.596','2026-12-01 06:04:01.588',1,955466.66,955467.00,'Thủ kho đã nhận lại hàng rớt; thủ quỹ đã thu tiền COD.','gg','CLOSED','2026-11-25 20:47:48.043','2026-12-01 06:04:01.592'),(7,'TRIP-IN-20261126-3695','INBOUND',1,1,NULL,3,'2026-11-29',NULL,1500.00,27900.00,NULL,'2026-11-26 13:55:28.848',NULL,NULL,0.00,0.00,NULL,'Chuyến nhập hàng NCC cho đơn PO-20261126-63700','COMPLETED','2026-11-26 13:54:41.327','2026-11-26 13:55:28.849'),(10,'INB-202611-9002','INBOUND',2,2,NULL,3,'2026-12-01',NULL,1500.00,0.00,NULL,NULL,NULL,NULL,0.00,0.00,NULL,'Chuyến xe nhập kho NPP Miền Bắc','WAITING_SHIP','2026-11-29 14:49:24.706','2026-11-29 14:49:24.706'),(11,'TRIP-20261201-4765','OUTBOUND',1,1,5,NULL,'2026-12-02','ADADSA',1500.00,0.00,NULL,NULL,NULL,NULL,0.00,0.00,NULL,NULL,'CANCELLED','2026-12-01 06:01:45.840','2026-12-01 06:02:36.392'),(12,'TRIP-20261201-2714','OUTBOUND',1,1,6,NULL,'2026-12-02','59C 231312',5000.00,420.00,'2026-12-01 14:49:20.075','2026-12-01 14:49:47.767','2026-12-01 14:50:51.220',1,1909666.60,1909667.00,'Thủ kho đã nhận lại hàng rớt; thủ quỹ đã thu tiền COD.',NULL,'CLOSED','2026-12-01 14:48:47.797','2026-12-01 14:50:51.222'),(13,'TRIP-IN-20261203-2756','INBOUND',8,8,NULL,1,'2026-12-02',NULL,1500.00,4350.00,NULL,NULL,NULL,NULL,0.00,0.00,NULL,'Chuyến nhập hàng NCC cho đơn PO-202611-9004','SHIPPING','2026-12-03 05:07:32.683','2026-12-03 05:07:32.683'),(14,'TRIP-IN-20261203-8980','INBOUND',1,1,NULL,3,'2026-12-02',NULL,1500.00,4200.00,NULL,NULL,NULL,NULL,0.00,0.00,NULL,'Chuyến nhập hàng NCC cho đơn PO-202611-9003','SHIPPING','2026-12-03 05:07:36.060','2026-12-03 05:07:36.060');
/*!40000 ALTER TABLE `delivery_trips` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `distributors`
--

DROP TABLE IF EXISTS `distributors`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `distributors` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `code` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `address` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` tinyint(1) NOT NULL DEFAULT '1',
  `channel` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `region` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `distributors_code_key` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `distributors`
--

LOCK TABLES `distributors` WRITE;
/*!40000 ALTER TABLE `distributors` DISABLE KEYS */;
INSERT INTO `distributors` VALUES (1,'NPP-TEST','Nhà Phân Phối Test','123 Nguyễn Văn Cừ, Quận 5, TP. Hồ Chí Minh','02838999999',1,'GT','Miền Nam','2026-11-25 19:58:02.074','2026-11-25 19:58:02.074'),(2,'G-10KF1292','Nhà Phân Phối G KF1292','KCN Quang Minh, Mê Linh, Hà Nội','02438889999',1,'GT','Miền Bắc','2026-11-25 20:08:45.308','2026-11-29 14:53:49.169'),(8,'NPP-DN-01','NPP Hoàng Long Đà Nẵng','45 Nguyễn Tất Thành, Liên Chiểu, Đà Nẵng','02363777888',1,'MT','Miền Trung','2026-11-29 14:49:02.641','2026-11-29 14:49:02.641');
/*!40000 ALTER TABLE `distributors` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `expenses`
--

DROP TABLE IF EXISTS `expenses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `expenses` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `distributor_id` bigint NOT NULL,
  `expense_code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `category` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount` decimal(14,2) NOT NULL,
  `expense_date` date NOT NULL,
  `description` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_by` bigint DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `expenses_expense_code_key` (`expense_code`),
  KEY `expenses_distributor_id_expense_date_idx` (`distributor_id`,`expense_date`),
  KEY `expenses_created_by_fkey` (`created_by`),
  CONSTRAINT `expenses_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `expenses_distributor_id_fkey` FOREIGN KEY (`distributor_id`) REFERENCES `distributors` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `expenses`
--

LOCK TABLES `expenses` WRITE;
/*!40000 ALTER TABLE `expenses` DISABLE KEYS */;
INSERT INTO `expenses` VALUES (2,1,'CP-202609-01','RENT',1500000.00,'2026-09-05','Chi phí thuê mặt bằng kho T09/2026',7,'2026-11-29 14:49:24.560','2026-11-29 14:53:49.332'),(3,1,'CP-202609-02','SALARY',2200000.00,'2026-09-28','Phụ cấp nhân sự giao nhận T09',7,'2026-11-29 14:49:24.569','2026-11-29 14:53:49.345'),(4,1,'CP-202610-01','RENT',1500000.00,'2026-10-05','Chi phí thuê mặt bằng kho T10/2026',7,'2026-11-29 14:49:24.578','2026-11-29 14:53:49.354'),(5,1,'CP-202610-02','LOGISTICS',1100000.00,'2026-10-19','Nhiên liệu & bảo trì xe giao hàng T10',7,'2026-11-29 14:49:24.586','2026-11-29 14:53:49.363'),(6,1,'CP-202611-01','MARKETING',950000.00,'2026-11-10','Chi phí trưng bày POSM tại điểm bán',7,'2026-11-29 14:49:24.593','2026-11-29 14:53:49.370'),(7,1,'CP-202611-02','UTILITY',650000.00,'2026-11-18','Điện nước & phần mềm kho T11',7,'2026-11-29 14:49:24.601','2026-11-29 14:53:49.380'),(8,2,'CP-202610-03','RENT',1200000.00,'2026-10-06','Thuê kho Miền Bắc tháng 10/2026',18,'2026-11-29 14:49:24.609','2026-11-29 14:53:49.386'),(9,2,'CP-202611-03','SALARY',1800000.00,'2026-11-20','Hoa hồng đội ngũ bán hàng & kho Miền Bắc',18,'2026-11-29 14:49:24.618','2026-11-29 14:53:49.395'),(10,8,'CP-202610-04','LOGISTICS',850000.00,'2026-10-22','Vận chuyển tuyến miền Trung T10',20,'2026-11-29 14:49:24.627','2026-11-29 14:53:49.400'),(11,8,'CP-202611-04','RENT',1100000.00,'2026-11-05','Thuê kho Đà Nẵng tháng 11/2026',20,'2026-11-29 14:49:24.635','2026-11-29 14:53:49.407');
/*!40000 ALTER TABLE `expenses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory_adjustment_items`
--

DROP TABLE IF EXISTS `inventory_adjustment_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `inventory_adjustment_items` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `adjustment_id` bigint NOT NULL,
  `lot_id` bigint NOT NULL,
  `quantity` decimal(14,2) NOT NULL,
  `from_status` enum('GOOD','DEFECTIVE','EXPIRED') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `to_status` enum('GOOD','DEFECTIVE','EXPIRED') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `new_product_id` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `inventory_adjustment_items_adjustment_id_fkey` (`adjustment_id`),
  KEY `inventory_adjustment_items_lot_id_fkey` (`lot_id`),
  KEY `inventory_adjustment_items_new_product_id_fkey` (`new_product_id`),
  CONSTRAINT `inventory_adjustment_items_adjustment_id_fkey` FOREIGN KEY (`adjustment_id`) REFERENCES `inventory_adjustments` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `inventory_adjustment_items_lot_id_fkey` FOREIGN KEY (`lot_id`) REFERENCES `stock_lots` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `inventory_adjustment_items_new_product_id_fkey` FOREIGN KEY (`new_product_id`) REFERENCES `products` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_adjustment_items`
--

LOCK TABLES `inventory_adjustment_items` WRITE;
/*!40000 ALTER TABLE `inventory_adjustment_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `inventory_adjustment_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory_adjustments`
--

DROP TABLE IF EXISTS `inventory_adjustments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `inventory_adjustments` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `adjustment_code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `distributor_id` bigint NOT NULL,
  `warehouse_id` bigint NOT NULL,
  `adjustment_type` enum('IMPORT','EXPORT','STATUS_CHANGE','SKU_CHANGE') COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('DRAFT','WAITING_APPROVAL','APPROVED','COMPLETED','REJECTED','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DRAFT',
  `reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_by` bigint DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `inventory_adjustments_adjustment_code_key` (`adjustment_code`),
  KEY `inventory_adjustments_distributor_id_status_idx` (`distributor_id`,`status`),
  KEY `inventory_adjustments_warehouse_id_fkey` (`warehouse_id`),
  KEY `inventory_adjustments_created_by_fkey` (`created_by`),
  CONSTRAINT `inventory_adjustments_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `inventory_adjustments_distributor_id_fkey` FOREIGN KEY (`distributor_id`) REFERENCES `distributors` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `inventory_adjustments_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_adjustments`
--

LOCK TABLES `inventory_adjustments` WRITE;
/*!40000 ALTER TABLE `inventory_adjustments` DISABLE KEYS */;
/*!40000 ALTER TABLE `inventory_adjustments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory_count_items`
--

DROP TABLE IF EXISTS `inventory_count_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `inventory_count_items` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `count_id` bigint NOT NULL,
  `lot_id` bigint NOT NULL,
  `system_quantity` decimal(14,2) NOT NULL DEFAULT '0.00',
  `actual_quantity` decimal(14,2) DEFAULT NULL,
  `variance` decimal(14,2) DEFAULT NULL,
  `reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `inventory_count_items_count_id_fkey` (`count_id`),
  KEY `inventory_count_items_lot_id_fkey` (`lot_id`),
  CONSTRAINT `inventory_count_items_count_id_fkey` FOREIGN KEY (`count_id`) REFERENCES `inventory_counts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `inventory_count_items_lot_id_fkey` FOREIGN KEY (`lot_id`) REFERENCES `stock_lots` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_count_items`
--

LOCK TABLES `inventory_count_items` WRITE;
/*!40000 ALTER TABLE `inventory_count_items` DISABLE KEYS */;
INSERT INTO `inventory_count_items` VALUES (1,1,207,0.00,0.00,-1.00,'Hư hỏng / Bể vỡ trong quá trình bốc xếp');
/*!40000 ALTER TABLE `inventory_count_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory_counts`
--

DROP TABLE IF EXISTS `inventory_counts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `inventory_counts` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `count_code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `distributor_id` bigint NOT NULL,
  `warehouse_id` bigint NOT NULL,
  `count_type` enum('MONTHLY','BY_SKU') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'MONTHLY',
  `status` enum('DRAFT','WAITING_APPROVAL','APPROVED','COMPLETED','REJECTED','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DRAFT',
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_by` bigint DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `inventory_counts_count_code_key` (`count_code`),
  KEY `inventory_counts_distributor_id_status_idx` (`distributor_id`,`status`),
  KEY `inventory_counts_warehouse_id_fkey` (`warehouse_id`),
  KEY `inventory_counts_created_by_fkey` (`created_by`),
  CONSTRAINT `inventory_counts_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `inventory_counts_distributor_id_fkey` FOREIGN KEY (`distributor_id`) REFERENCES `distributors` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `inventory_counts_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_counts`
--

LOCK TABLES `inventory_counts` WRITE;
/*!40000 ALTER TABLE `inventory_counts` DISABLE KEYS */;
INSERT INTO `inventory_counts` VALUES (1,'KK-202611-9001',1,1,'MONTHLY','WAITING_APPROVAL','Kiểm kê định kỳ cuối tháng 11/2026 — Chờ Admin phê duyệt cân kho',8,'2026-11-29 14:49:24.778');
/*!40000 ALTER TABLE `inventory_counts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory_transactions`
--

DROP TABLE IF EXISTS `inventory_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `inventory_transactions` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `transaction_code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `direction` enum('IN','OUT') COLLATE utf8mb4_unicode_ci NOT NULL,
  `lot_id` bigint NOT NULL,
  `warehouse_id` bigint NOT NULL,
  `quantity` decimal(14,2) NOT NULL,
  `unit_price` decimal(14,2) NOT NULL DEFAULT '0.00',
  `reference_type` enum('SALES_ORDER','PURCHASE_ORDER','STOCK_TRANSFER','INVENTORY_ADJUSTMENT','INVENTORY_COUNT','PURCHASE_RETURN','MANUAL') COLLATE utf8mb4_unicode_ci NOT NULL,
  `reference_id` bigint NOT NULL,
  `created_by` bigint DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `inventory_transactions_transaction_code_key` (`transaction_code`),
  KEY `inventory_transactions_lot_id_idx` (`lot_id`),
  KEY `inventory_transactions_reference_type_reference_id_idx` (`reference_type`,`reference_id`),
  KEY `inventory_transactions_created_at_idx` (`created_at`),
  KEY `inventory_transactions_warehouse_id_fkey` (`warehouse_id`),
  KEY `inventory_transactions_created_by_fkey` (`created_by`),
  CONSTRAINT `inventory_transactions_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `inventory_transactions_lot_id_fkey` FOREIGN KEY (`lot_id`) REFERENCES `stock_lots` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `inventory_transactions_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=108 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_transactions`
--

LOCK TABLES `inventory_transactions` WRITE;
/*!40000 ALTER TABLE `inventory_transactions` DISABLE KEYS */;
INSERT INTO `inventory_transactions` VALUES (1,'TXN-IN-1795639194990-709','IN',205,1,100.00,95000.00,'PURCHASE_ORDER',1,NULL,'2026-11-25 20:39:54.992'),(2,'TXN-IN-1795639195009-534','IN',206,1,100.00,552000.00,'PURCHASE_ORDER',1,NULL,'2026-11-25 20:39:55.011'),(3,'TXN-OUT-1795639402452-3663','OUT',207,1,4.00,265000.00,'SALES_ORDER',3,NULL,'2026-11-25 20:43:22.454'),(4,'TXN-OUT-1795639402472-8424','OUT',208,1,6.00,2733.33,'SALES_ORDER',3,NULL,'2026-11-25 20:43:22.473'),(5,'TXN-OUT-1795639402492-2160','OUT',209,1,8.00,265000.00,'SALES_ORDER',4,NULL,'2026-11-25 20:43:22.494'),(6,'TXN-OUT-1795639402511-4219','OUT',210,1,5.00,2733.33,'SALES_ORDER',4,NULL,'2026-11-25 20:43:22.513'),(7,'TXN-OUT-1795639402521-5460','OUT',207,1,12.00,265000.00,'SALES_ORDER',5,NULL,'2026-11-25 20:43:22.523'),(8,'TXN-OUT-1795639402542-9843','OUT',211,1,15.00,8000.00,'SALES_ORDER',6,NULL,'2026-11-25 20:43:22.543'),(11,'TXN-IN-20261126-585001','IN',214,1,30.00,265000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.716'),(12,'TXN-IN-20261126-200002','IN',215,1,30.00,8000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.730'),(13,'TXN-IN-20261126-197003','IN',216,1,30.00,2733.33,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.748'),(14,'TXN-IN-20261126-462004','IN',217,1,30.00,2340.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.758'),(15,'TXN-IN-20261126-100005','IN',218,1,30.00,5833.33,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.766'),(16,'TXN-IN-20261126-837006','IN',219,1,30.00,3833.33,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.775'),(17,'TXN-IN-20261126-366007','IN',220,1,30.00,3833.33,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.784'),(18,'TXN-IN-20261126-905008','IN',221,1,30.00,3833.33,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.794'),(19,'TXN-IN-20261126-741009','IN',222,1,30.00,3833.33,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.803'),(20,'TXN-IN-20261126-979010','IN',223,1,30.00,2000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.812'),(21,'TXN-IN-20261126-400011','IN',224,1,30.00,5833.33,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.821'),(22,'TXN-IN-20261126-262012','IN',225,1,30.00,5833.33,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.832'),(23,'TXN-IN-20261126-665013','IN',226,1,30.00,2586.67,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.843'),(24,'TXN-IN-20261126-345014','IN',227,1,30.00,3600.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.853'),(25,'TXN-IN-20261126-453015','IN',228,1,30.00,3600.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.865'),(26,'TXN-IN-20261126-176016','IN',229,1,30.00,2484.85,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.877'),(27,'TXN-IN-20261126-759017','IN',230,1,30.00,7500.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.888'),(28,'TXN-IN-20261126-702018','IN',231,1,30.00,13000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.900'),(29,'TXN-IN-20261126-984019','IN',232,1,30.00,8000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.912'),(30,'TXN-IN-20261126-879020','IN',233,1,30.00,7500.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.923'),(31,'TXN-IN-20261126-553021','IN',234,1,30.00,7500.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.934'),(32,'TXN-IN-20261126-907022','IN',235,1,30.00,7500.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.944'),(33,'TXN-IN-20261126-804023','IN',236,1,30.00,7500.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.955'),(34,'TXN-IN-20261126-212024','IN',237,1,30.00,12000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.966'),(35,'TXN-IN-20261126-435025','IN',238,1,30.00,12000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.976'),(36,'TXN-IN-20261126-341026','IN',239,1,30.00,12000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.987'),(37,'TXN-IN-20261126-876027','IN',240,1,30.00,10700.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:27.999'),(38,'TXN-IN-20261126-254028','IN',241,1,30.00,7500.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.011'),(39,'TXN-IN-20261126-795029','IN',242,1,30.00,13000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.024'),(40,'TXN-IN-20261126-932030','IN',243,1,30.00,10708.33,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.035'),(41,'TXN-IN-20261126-828031','IN',244,1,30.00,9500.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.046'),(42,'TXN-IN-20261126-889032','IN',245,1,30.00,9500.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.058'),(43,'TXN-IN-20261126-598033','IN',246,1,30.00,9500.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.069'),(44,'TXN-IN-20261126-272034','IN',247,1,30.00,15000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.083'),(45,'TXN-IN-20261126-168035','IN',248,1,30.00,15000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.096'),(46,'TXN-IN-20261126-156036','IN',249,1,30.00,15000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.108'),(47,'TXN-IN-20261126-150037','IN',250,1,30.00,24000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.119'),(48,'TXN-IN-20261126-149038','IN',251,1,30.00,24000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.132'),(49,'TXN-IN-20261126-696039','IN',252,1,30.00,24000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.143'),(50,'TXN-IN-20261126-407040','IN',253,1,30.00,24000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.153'),(51,'TXN-IN-20261126-350041','IN',254,1,30.00,24000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.164'),(52,'TXN-IN-20261126-281042','IN',255,1,30.00,13000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.176'),(53,'TXN-IN-20261126-770043','IN',256,1,30.00,10666.67,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.188'),(54,'TXN-IN-20261126-876044','IN',257,1,30.00,10666.67,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.200'),(55,'TXN-IN-20261126-265045','IN',258,1,30.00,16400.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.212'),(56,'TXN-IN-20261126-572046','IN',259,1,30.00,16400.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.224'),(57,'TXN-IN-20261126-198047','IN',260,1,30.00,28000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.236'),(58,'TXN-IN-20261126-685048','IN',261,1,30.00,8000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.248'),(59,'TXN-IN-20261126-953049','IN',262,1,30.00,95000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.260'),(60,'TXN-IN-20261126-429050','IN',263,1,30.00,95000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.274'),(61,'TXN-IN-20261126-324051','IN',264,1,30.00,12700.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.286'),(62,'TXN-IN-20261126-686052','IN',265,1,30.00,61500.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.299'),(63,'TXN-IN-20261126-999053','IN',266,1,30.00,61500.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.315'),(64,'TXN-IN-20261126-598054','IN',267,1,30.00,75600.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.328'),(65,'TXN-IN-20261126-158055','IN',268,1,30.00,8386.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.342'),(66,'TXN-IN-20261126-978056','IN',269,1,30.00,8386.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.356'),(67,'TXN-IN-20261126-147057','IN',270,1,30.00,8386.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.370'),(68,'TXN-IN-20261126-435058','IN',271,1,30.00,8386.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.384'),(69,'TXN-IN-20261126-679059','IN',272,1,30.00,14000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.398'),(70,'TXN-IN-20261126-712060','IN',273,1,30.00,75600.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.412'),(71,'TXN-IN-20261126-176061','IN',274,1,30.00,12700.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.425'),(72,'TXN-IN-20261126-404062','IN',275,1,30.00,8000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.439'),(73,'TXN-IN-20261126-344063','IN',276,1,30.00,8000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.452'),(74,'TXN-IN-20261126-758064','IN',277,1,30.00,96000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.465'),(75,'TXN-IN-20261126-541065','IN',278,1,30.00,70000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.477'),(76,'TXN-IN-20261126-950066','IN',279,1,30.00,12600.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.490'),(77,'TXN-IN-20261126-761067','IN',280,1,30.00,12600.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.501'),(78,'TXN-IN-20261126-814068','IN',281,1,30.00,8386.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.513'),(79,'TXN-IN-20261126-324069','IN',282,1,30.00,61500.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.524'),(80,'TXN-IN-20261126-383070','IN',283,1,30.00,15400.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.536'),(81,'TXN-IN-20261126-270071','IN',284,1,30.00,14000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.549'),(82,'TXN-IN-20261126-365072','IN',285,1,30.00,73600.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.562'),(83,'TXN-IN-20261126-471073','IN',286,1,30.00,45000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.574'),(84,'TXN-IN-20261126-133074','IN',287,1,30.00,28000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.587'),(85,'TXN-IN-20261126-919075','IN',288,1,30.00,18000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.598'),(86,'TXN-IN-20261126-922076','IN',289,1,30.00,69000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.609'),(87,'TXN-IN-20261126-631077','IN',290,1,30.00,85000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.617'),(88,'TXN-IN-20261126-280078','IN',291,1,30.00,85000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.627'),(89,'TXN-IN-20261126-243079','IN',292,1,30.00,114800.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.637'),(90,'TXN-IN-20261126-565080','IN',293,1,30.00,62800.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.649'),(91,'TXN-IN-20261126-268081','IN',294,1,30.00,46000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.661'),(92,'TXN-IN-20261126-903082','IN',295,1,30.00,46000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.674'),(93,'TXN-IN-20261126-425083','IN',296,1,30.00,56500.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.684'),(94,'TXN-IN-20261126-999084','IN',297,1,30.00,90300.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.697'),(95,'TXN-IN-20261126-942085','IN',298,1,30.00,27500.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.708'),(96,'TXN-IN-20261126-244086','IN',299,1,30.00,27500.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.720'),(97,'TXN-IN-20261126-178087','IN',300,1,30.00,22200.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.733'),(98,'TXN-IN-20261126-509088','IN',301,1,30.00,51000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.746'),(99,'TXN-IN-20261126-930089','IN',302,1,30.00,71500.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.759'),(100,'TXN-IN-20261126-748090','IN',303,1,30.00,31200.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.771'),(101,'TXN-IN-20261126-283091','IN',304,1,30.00,44500.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.783'),(102,'TXN-IN-20261126-600092','IN',305,1,30.00,51800.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.797'),(103,'TXN-IN-20261126-828093','IN',306,1,30.00,40000.00,'PURCHASE_ORDER',4,NULL,'2026-11-26 13:55:28.809'),(104,'TXN-OUT-1796105018953-7019','OUT',216,1,2.00,2733.33,'SALES_ORDER',2,1,'2026-12-01 06:03:38.954'),(105,'TXN-OUT-1796105021586-2263','OUT',205,1,10.00,95000.00,'SALES_ORDER',8,1,'2026-12-01 06:03:41.587'),(106,'TXN-OUT-1796136587727-4248','OUT',214,1,7.00,265000.00,'SALES_ORDER',25,1,'2026-12-01 14:49:47.729'),(107,'TXN-OUT-1796136587752-6442','OUT',216,1,20.00,2733.33,'SALES_ORDER',25,1,'2026-12-01 14:49:47.754');
/*!40000 ALTER TABLE `inventory_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `invoices`
--

DROP TABLE IF EXISTS `invoices`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `invoices` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `invoice_code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sales_order_id` bigint NOT NULL,
  `distributor_id` bigint NOT NULL,
  `invoice_date` date NOT NULL,
  `due_date` date NOT NULL,
  `subtotal` decimal(14,2) NOT NULL,
  `vat_rate` decimal(5,4) NOT NULL DEFAULT '0.1000',
  `vat_amount` decimal(14,2) NOT NULL,
  `total_amount` decimal(14,2) NOT NULL,
  `paid_amount` decimal(14,2) NOT NULL DEFAULT '0.00',
  `status` enum('UNPAID','PARTIALLY_PAID','PAID','OVERDUE') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'UNPAID',
  `invoice_discount_amount` decimal(14,2) NOT NULL DEFAULT '0.00',
  `applied_invoice_promotion_id` bigint DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `invoices_invoice_code_key` (`invoice_code`),
  UNIQUE KEY `invoices_sales_order_id_key` (`sales_order_id`),
  KEY `invoices_distributor_id_status_idx` (`distributor_id`,`status`),
  KEY `invoices_applied_invoice_promotion_id_fkey` (`applied_invoice_promotion_id`),
  CONSTRAINT `invoices_applied_invoice_promotion_id_fkey` FOREIGN KEY (`applied_invoice_promotion_id`) REFERENCES `promotions` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `invoices_distributor_id_fkey` FOREIGN KEY (`distributor_id`) REFERENCES `distributors` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `invoices_sales_order_id_fkey` FOREIGN KEY (`sales_order_id`) REFERENCES `sales_orders` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `invoices`
--

LOCK TABLES `invoices` WRITE;
/*!40000 ALTER TABLE `invoices` DISABLE KEYS */;
INSERT INTO `invoices` VALUES (1,'HD-AUTO-4',4,1,'2026-09-08','2026-09-23',2133666.65,0.1000,213367.00,2347033.65,0.00,'UNPAID',0.00,NULL,'2026-11-29 14:49:24.224','2026-11-29 14:49:24.224'),(2,'HD-AUTO-5',5,1,'2026-09-07','2026-09-22',3180000.00,0.1000,318000.00,3498000.00,0.00,'UNPAID',0.00,NULL,'2026-11-29 14:49:24.236','2026-11-29 14:49:24.236'),(3,'HD-AUTO-3',3,1,'2026-09-08','2026-09-23',1076399.98,0.1000,107640.00,1184039.98,1184039.98,'PAID',0.00,NULL,'2026-11-29 14:49:24.246','2026-11-29 14:49:24.246'),(4,'HD-AUTO-6',6,1,'2026-09-06','2026-09-21',120000.00,0.1000,12000.00,132000.00,132000.00,'PAID',0.00,NULL,'2026-11-29 14:49:24.266','2026-11-29 14:49:24.266'),(5,'HD-202609-1001',13,1,'2026-09-12','2026-09-27',5020000.00,0.1000,502000.00,5522000.00,5522000.00,'PAID',0.00,NULL,'2026-11-29 14:49:24.310','2026-11-29 14:49:24.310'),(6,'HD-202610-1002',14,1,'2026-10-10','2026-10-25',3750000.00,0.1000,375000.00,4125000.00,4125000.00,'PAID',0.00,NULL,'2026-11-29 14:49:24.347','2026-11-29 14:49:24.347'),(7,'HD-202610-1003',15,1,'2026-10-20','2026-11-04',4770000.00,0.1000,461000.00,5071000.00,5071000.00,'PAID',160000.00,12,'2026-11-29 14:49:24.378','2026-11-29 14:49:24.378'),(8,'HD-202610-AR35',16,1,'2026-10-05','2026-10-20',3180000.00,0.1000,318000.00,3498000.00,1000000.00,'OVERDUE',0.00,NULL,'2026-11-29 14:49:24.405','2026-11-29 14:49:24.405'),(9,'HD-202611-AR20',17,1,'2026-10-24','2026-11-08',2650000.00,0.1000,265000.00,2915000.00,0.00,'OVERDUE',0.00,NULL,'2026-11-29 14:49:24.440','2026-11-29 14:49:24.440'),(10,'HD-202610-2001',18,2,'2026-10-14','2026-10-29',6800000.00,0.1000,680000.00,7480000.00,7480000.00,'PAID',0.00,NULL,'2026-11-29 14:49:24.463','2026-11-29 14:49:24.463'),(11,'HD-202611-AR08',19,2,'2026-11-06','2026-11-21',3710000.00,0.1000,371000.00,4081000.00,1500000.00,'OVERDUE',0.00,NULL,'2026-11-29 14:49:24.489','2026-11-29 14:49:24.489'),(12,'HD-202610-3001',20,8,'2026-10-16','2026-10-31',4982000.00,0.1000,498200.00,5480200.00,5480200.00,'PAID',0.00,NULL,'2026-11-29 14:49:24.517','2026-11-29 14:49:24.517'),(13,'HD-202611-3002',21,8,'2026-11-26','2026-12-11',4786600.00,0.1000,478660.00,5265260.00,2000000.00,'PARTIALLY_PAID',0.00,NULL,'2026-11-29 14:49:24.545','2026-11-29 14:49:24.545'),(14,'HD-202611-1009',22,1,'2026-11-15','2026-11-30',35800000.00,0.1000,3580000.00,39380000.00,39380000.00,'PAID',0.00,NULL,'2026-11-29 14:51:48.036','2026-11-29 14:51:48.036'),(15,'HD-202611-2009',23,2,'2026-11-14','2026-11-29',23850000.00,0.1000,2385000.00,26235000.00,26235000.00,'PAID',0.00,NULL,'2026-11-29 14:51:48.066','2026-11-29 14:51:48.066'),(16,'HD-202611-3009',24,8,'2026-11-18','2026-12-03',17225000.00,0.1000,1722500.00,18947500.00,18947500.00,'PAID',0.00,NULL,'2026-11-29 14:51:48.091','2026-11-29 14:51:48.091');
/*!40000 ALTER TABLE `invoices` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `notifications`
--

DROP TABLE IF EXISTS `notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notifications` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `type` enum('STOCKTAKE_ASSIGNED','STOCKTAKE_SUBMITTED','STOCKTAKE_APPROVED','STOCKTAKE_REJECTED','STOCK_EXPORT_REQUESTED','STOCK_EXPORT_COMPLETED','PROMOTION_CIRCULAR','PROMOTION_CLAIM_SUBMITTED','PROMOTION_CLAIM_APPROVED','PROMOTION_CLAIM_REJECTED','PO_SUBMITTED','PO_APPROVED','PO_REJECTED') COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `body` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `receiver_id` bigint NOT NULL,
  `sender_id` bigint DEFAULT NULL,
  `reference_id` bigint DEFAULT NULL,
  `ref_type` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `navigate_to` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_read` tinyint(1) NOT NULL DEFAULT '0',
  `read_at` datetime(3) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `notifications_receiver_id_is_read_idx` (`receiver_id`,`is_read`),
  KEY `notifications_created_at_idx` (`created_at`),
  KEY `notifications_sender_id_fkey` (`sender_id`),
  CONSTRAINT `notifications_receiver_id_fkey` FOREIGN KEY (`receiver_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `notifications_sender_id_fkey` FOREIGN KEY (`sender_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=44 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notifications`
--

LOCK TABLES `notifications` WRITE;
/*!40000 ALTER TABLE `notifications` DISABLE KEYS */;
INSERT INTO `notifications` VALUES (24,'PROMOTION_CLAIM_SUBMITTED','Yêu cầu thu hồi KM mới: THKM-202610-2572','Đại lý Kiểm thử NPP-E2E-1558 gửi thu hồi KM tháng 2026-10: 120.000 đ & 2 ĐVT hàng KM (1 đơn đã đóng).',1,1,1,'PROMOTION_CLAIM','/promotions/claims',0,NULL,'2026-11-29 13:54:52.132'),(33,'PROMOTION_CLAIM_SUBMITTED','Yêu cầu thu hồi KM mới: THKM-202610-7027','Đại lý Kiểm thử NPP-E2E-7726 gửi thu hồi KM tháng 2026-10: 120.000 đ & 2 ĐVT hàng KM (1 đơn đã đóng).',1,1,2,'PROMOTION_CLAIM','/promotions/claims',0,NULL,'2026-11-29 14:16:48.587'),(35,'PO_SUBMITTED','Đơn PO chờ duyệt: PO-20261129-43837','Đại lý Kiểm thử NPP-E2E-7726 vừa gửi đơn đặt mua PO-20261129-43837 chờ Công ty chủ quản phê duyệt.',1,NULL,6,'PURCHASE_ORDER','/purchase/purchase-orders/6',0,NULL,'2026-11-29 14:16:49.127'),(37,'PO_SUBMITTED','Đơn PO chờ duyệt: PO-20261129-43837','Đại lý Kiểm thử NPP-E2E-7726 vừa gửi đơn đặt mua PO-20261129-43837 chờ Công ty chủ quản phê duyệt.',1,NULL,6,'PURCHASE_ORDER','/purchase/purchase-orders/6',0,NULL,'2026-11-29 14:16:49.485'),(39,'STOCK_EXPORT_REQUESTED','Yêu cầu xuất kho mới','Chuyến xe TRIP-20261201-2714 đã sẵn sàng, vui lòng chuẩn bị hàng và xác nhận xuất kho.',8,NULL,12,'delivery_trip','/warehouse/delivery/12',0,NULL,'2026-12-01 14:49:14.121'),(40,'PO_APPROVED','Đơn PO đã được Admin duyệt: PO-202611-9004','Đơn đặt hàng PO-202611-9004 đã được Công ty chủ quản phê duyệt và phát hành chuyến nhập kho.',22,1,10,'PURCHASE_ORDER','/purchase/purchase-orders/10',0,NULL,'2026-12-03 05:07:32.715'),(41,'PO_APPROVED','Đơn PO đã được Admin duyệt: PO-202611-9004','Đơn đặt hàng PO-202611-9004 đã được Công ty chủ quản phê duyệt và phát hành chuyến nhập kho.',20,1,10,'PURCHASE_ORDER','/purchase/purchase-orders/10',0,NULL,'2026-12-03 05:07:32.715'),(42,'PO_APPROVED','Đơn PO đã được Admin duyệt: PO-202611-9003','Đơn đặt hàng PO-202611-9003 đã được Công ty chủ quản phê duyệt và phát hành chuyến nhập kho.',8,1,9,'PURCHASE_ORDER','/purchase/purchase-orders/9',0,NULL,'2026-12-03 05:07:36.076'),(43,'PO_APPROVED','Đơn PO đã được Admin duyệt: PO-202611-9003','Đơn đặt hàng PO-202611-9003 đã được Công ty chủ quản phê duyệt và phát hành chuyến nhập kho.',7,1,9,'PURCHASE_ORDER','/purchase/purchase-orders/9',0,NULL,'2026-12-03 05:07:36.076');
/*!40000 ALTER TABLE `notifications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `order_status_history`
--

DROP TABLE IF EXISTS `order_status_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `order_status_history` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `sales_order_id` bigint NOT NULL,
  `from_status` enum('PENDING','SUBMITTED','ALLOCATED','SHIPPED','DELIVERED','DELIVERY_FAILED','INVOICED','PAID','CANCELLED') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `to_status` enum('PENDING','SUBMITTED','ALLOCATED','SHIPPED','DELIVERED','DELIVERY_FAILED','INVOICED','PAID','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL,
  `changed_by` bigint DEFAULT NULL,
  `changed_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  KEY `order_status_history_sales_order_id_fkey` (`sales_order_id`),
  KEY `order_status_history_changed_by_fkey` (`changed_by`),
  CONSTRAINT `order_status_history_changed_by_fkey` FOREIGN KEY (`changed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `order_status_history_sales_order_id_fkey` FOREIGN KEY (`sales_order_id`) REFERENCES `sales_orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=41 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `order_status_history`
--

LOCK TABLES `order_status_history` WRITE;
/*!40000 ALTER TABLE `order_status_history` DISABLE KEYS */;
INSERT INTO `order_status_history` VALUES (1,1,NULL,'PENDING',2,'2026-09-09 08:15:00.000',NULL,'Tạo mới đơn hàng bởi ĐDKD'),(2,2,NULL,'PENDING',3,'2026-09-09 09:00:00.000',NULL,'Tạo mới đơn hàng bởi ĐDKD'),(3,3,NULL,'PENDING',2,'2026-09-08 14:30:00.000',NULL,'Tạo mới đơn hàng bởi ĐDKD'),(4,3,'PENDING','ALLOCATED',1,'2026-09-08 15:30:00.000',NULL,'Chuyển trạng thái sang ALLOCATED'),(5,4,NULL,'PENDING',4,'2026-09-08 10:00:00.000',NULL,'Tạo mới đơn hàng bởi ĐDKD'),(6,4,'PENDING','SHIPPED',1,'2026-09-08 11:00:00.000',NULL,'Chuyển trạng thái sang SHIPPED'),(7,5,NULL,'PENDING',3,'2026-09-07 11:20:00.000',NULL,'Tạo mới đơn hàng bởi ĐDKD'),(8,5,'PENDING','DELIVERED',1,'2026-09-07 12:20:00.000',NULL,'Chuyển trạng thái sang DELIVERED'),(9,6,NULL,'PENDING',2,'2026-09-06 09:10:00.000',NULL,'Tạo mới đơn hàng bởi ĐDKD'),(10,6,'PENDING','PAID',1,'2026-09-06 10:10:00.000',NULL,'Chuyển trạng thái sang PAID'),(11,7,NULL,'PENDING',4,'2026-09-08 16:00:00.000',NULL,'Tạo mới đơn hàng bởi ĐDKD'),(12,7,'PENDING','CANCELLED',1,'2026-09-08 17:00:00.000','Khách hàng đổi ý, yêu cầu huỷ đơn','Chuyển trạng thái sang CANCELLED'),(13,4,'SHIPPED','DELIVERED',NULL,'2026-11-25 20:33:13.534',NULL,'Chuyến xe [TRIP-20260909-001] hoàn tất. Đơn hàng tự động xác nhận đã giao.'),(14,3,'ALLOCATED','ALLOCATED',1,'2026-11-25 20:35:09.052',NULL,'Đã xếp lên xe tải [59C 231312] - Trọng lượng đơn: 100 kg.'),(15,3,'ALLOCATED','SHIPPED',NULL,'2026-11-25 20:37:07.295',NULL,'Chuyến xe [TRIP-20261125-6045] đã xuất bến. Đang vận chuyển đến điểm giao.'),(16,3,'SHIPPED','DELIVERED',NULL,'2026-11-25 20:37:41.744',NULL,'Chuyến xe [TRIP-20261125-6045] hoàn tất. Đơn hàng tự động xác nhận đã giao đủ.'),(17,8,NULL,'PENDING',1,'2026-11-25 20:47:14.021',NULL,'Tạo mới đơn đặt hàng bán (Biểu mẫu BH_BM1)'),(18,8,'PENDING','ALLOCATED',1,'2026-11-25 20:47:20.845',NULL,'Xác nhận đơn và tự động phân bổ lô theo FEFO (giữ chỗ Reserved Stock)'),(19,8,'ALLOCATED','ALLOCATED',1,'2026-11-25 20:47:58.243',NULL,'Đã xếp lên xe tải [59C 231312] - Trọng lượng đơn: 100 kg.'),(20,2,'PENDING','PENDING',1,'2026-11-26 14:12:49.175',NULL,'Xoá sản phẩm [Phở Bò CHIN-SU Story 30gói x 80gr] khỏi đơn hàng'),(21,2,'PENDING','ALLOCATED',1,'2026-11-26 14:12:55.791',NULL,'Xác nhận đơn và tự động phân bổ lô theo FEFO (giữ chỗ Reserved Stock)'),(22,1,'PENDING','PENDING',1,'2026-11-26 14:21:06.439',NULL,'Điều chỉnh số lượng SP [Cà phê Wake up Mekong 12bịch x 6dây x 10stick x 18gr] từ 2 về 0 (Cắt giảm do hết tồn kho). Lý do: Kế toán điều chỉnh do thiếu tồn kho'),(23,3,'DELIVERED','PAID',1,'2026-11-27 07:15:21.487',NULL,'Đối soát công nợ / thanh toán hoàn tất - Đóng đơn hàng'),(24,2,'ALLOCATED','ALLOCATED',1,'2026-12-01 06:01:56.784',NULL,'Đã xếp lên xe tải [ADADSA] - Trọng lượng đơn: 20 kg.'),(25,2,'ALLOCATED','ALLOCATED',NULL,'2026-12-01 06:02:36.389','Hủy chuyến xe','Chuyến xe [TRIP-20261201-4765] bị hủy. Hoàn đơn về hàng đợi bốc xếp.'),(26,2,'ALLOCATED','ALLOCATED',1,'2026-12-01 06:02:48.245',NULL,'Đã xếp lên xe tải [59C 231312] - Trọng lượng đơn: 20 kg.'),(27,2,'ALLOCATED','SHIPPED',NULL,'2026-12-01 06:03:24.283',NULL,'Chuyến xe [TRIP-20261125-7900] đã xuất bến. Đang vận chuyển đến điểm giao.'),(28,8,'ALLOCATED','SHIPPED',NULL,'2026-12-01 06:03:24.290',NULL,'Chuyến xe [TRIP-20261125-7900] đã xuất bến. Đang vận chuyển đến điểm giao.'),(29,2,'SHIPPED','DELIVERED',1,'2026-12-01 06:03:38.961',NULL,'Đại lý đã nhận đủ hàng 100% thành công.'),(30,8,'SHIPPED','DELIVERED',1,'2026-12-01 06:03:41.594',NULL,'Đại lý đã nhận đủ hàng 100% thành công.'),(31,25,'PENDING','ALLOCATED',1,'2026-12-01 14:48:00.719',NULL,'Xác nhận đơn và tự động phân bổ lô theo FEFO (giữ chỗ Reserved Stock)'),(32,25,'ALLOCATED','ALLOCATED',1,'2026-12-01 14:48:57.907',NULL,'Đã xếp lên xe tải [59C 231312] - Trọng lượng đơn: 420 kg.'),(33,25,'ALLOCATED','SHIPPED',NULL,'2026-12-01 14:49:20.082',NULL,'Chuyến xe [TRIP-20261201-2714] đã xuất bến. Đang vận chuyển đến điểm giao.'),(34,25,'SHIPPED','DELIVERED',1,'2026-12-01 14:49:47.762','Giao một phần (đơn rớt mặt hàng)','Giao một phần (Thực giao: 27 thùng, rớt: 15 thùng). Lý do: Khách hang nhận 1 phần do thiếu vốn. Số lượng rớt đã được hoàn về tồn khả dụng trong kho.'),(35,27,NULL,'PENDING',1,'2026-12-03 04:51:59.902',NULL,'Tạo mới đơn đặt hàng bán (Biểu mẫu BH_BM1). Ghi chú: Giao nhanh (Khuyến mãi áp dụng: Chiết khấu Bậc 1 — Đơn từ 2 triệu giảm 3%)'),(36,27,'PENDING','PENDING',1,'2026-12-03 04:58:40.542',NULL,'Điều chỉnh số lượng SP [Hotdog Ponnie giòn ăn liền vị phô mai bắp 4hộp x 20gói x 20gr] từ 28 thành 25. Lý do: Chỉnh sửa đơn hàng từ giao diện chi tiết'),(37,27,'PENDING','ALLOCATED',1,'2026-12-03 04:59:21.521',NULL,'Xác nhận đơn và tự động phân bổ lô theo FEFO (giữ chỗ Reserved Stock)'),(38,26,'PENDING','PENDING',1,'2026-12-03 05:00:40.215',NULL,'Thêm sản phẩm [Cà phê hòa tan Vinacafé CHẤT 3in1 Sài Gòn Đậm Vị 24bịch x 290gr] - SL: 3'),(39,26,'PENDING','ALLOCATED',1,'2026-12-03 05:06:01.608',NULL,'Xác nhận đơn và tự động phân bổ lô theo FEFO (giữ chỗ Reserved Stock)'),(40,27,'ALLOCATED','CANCELLED',1,'2026-12-03 05:20:49.373','huy4','Huỷ đơn hàng: huy4');
/*!40000 ALTER TABLE `order_status_history` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payments`
--

DROP TABLE IF EXISTS `payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `payments` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `invoice_id` bigint NOT NULL,
  `amount` decimal(14,2) NOT NULL,
  `payment_method` enum('CASH','BANK_TRANSFER','CHECK') COLLATE utf8mb4_unicode_ci NOT NULL,
  `payment_date` date NOT NULL,
  `note` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `payments_invoice_id_fkey` (`invoice_id`),
  CONSTRAINT `payments_invoice_id_fkey` FOREIGN KEY (`invoice_id`) REFERENCES `invoices` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payments`
--

LOCK TABLES `payments` WRITE;
/*!40000 ALTER TABLE `payments` DISABLE KEYS */;
INSERT INTO `payments` VALUES (1,3,1184039.98,'BANK_TRANSFER','2026-09-10','Thu tiền đơn SO-20260909-0003','2026-11-29 14:49:24.253'),(2,4,132000.00,'CASH','2026-09-08','Thu tiền đơn SO-20260909-0006','2026-11-29 14:49:24.278'),(3,5,5522000.00,'BANK_TRANSFER','2026-09-20','Thanh toán công nợ hóa đơn','2026-11-29 14:49:24.320'),(4,6,4125000.00,'CASH','2026-10-18','Thanh toán công nợ hóa đơn','2026-11-29 14:49:24.355'),(5,7,5071000.00,'BANK_TRANSFER','2026-10-28','Thanh toán công nợ hóa đơn','2026-11-29 14:49:24.385'),(6,8,1000000.00,'CASH','2026-10-25','Trả trước 1 triệu','2026-11-29 14:49:24.414'),(7,10,7480000.00,'BANK_TRANSFER','2026-10-24','Thanh toán công nợ hóa đơn','2026-11-29 14:49:24.469'),(8,11,1500000.00,'CHECK','2026-11-19','Thanh toán công nợ hóa đơn','2026-11-29 14:49:24.497'),(9,12,5480200.00,'BANK_TRANSFER','2026-10-25','Thanh toán công nợ hóa đơn','2026-11-29 14:49:24.525'),(10,13,2000000.00,'CASH','2026-11-28','Thanh toán công nợ hóa đơn','2026-11-29 14:49:24.552'),(11,14,39380000.00,'BANK_TRANSFER','2026-11-22','Thanh toán công nợ hóa đơn','2026-11-29 14:51:48.047'),(12,15,26235000.00,'BANK_TRANSFER','2026-11-21','Thanh toán công nợ hóa đơn','2026-11-29 14:51:48.073'),(13,16,18947500.00,'CASH','2026-11-24','Thanh toán công nợ hóa đơn','2026-11-29 14:51:48.098');
/*!40000 ALTER TABLE `payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `permissions`
--

DROP TABLE IF EXISTS `permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `permissions` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `resource` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `action` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `permissions_resource_action_key` (`resource`,`action`)
) ENGINE=InnoDB AUTO_INCREMENT=39 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `permissions`
--

LOCK TABLES `permissions` WRITE;
/*!40000 ALTER TABLE `permissions` DISABLE KEYS */;
INSERT INTO `permissions` VALUES (1,'sales_orders','view','Xem đơn bán hàng (SO)','Xem danh sách và chi tiết đơn bán hàng','2026-11-25 20:08:44.552'),(2,'sales_orders','create','Lập đơn bán hàng mới','Tạo đơn hàng bán cho khách/đại lý','2026-11-25 20:08:44.556'),(3,'sales_orders','edit','Chỉnh sửa đơn hàng bán','Cập nhật mặt hàng, số lượng, giảm giá','2026-11-25 20:08:44.561'),(4,'sales_orders','confirm','Xác nhận chốt đơn (Kế toán)','Xác nhận đơn hàng, chuyển trạng thái soạn/giao','2026-11-25 20:08:44.566'),(5,'sales_orders','cancel','Hủy đơn hàng bán','Hủy đơn bán hàng khi có yêu cầu','2026-11-25 20:08:44.570'),(6,'sales_orders','close','Đóng/Quyết toán đơn bán','Đóng đơn hàng và quyết toán công nợ','2026-11-25 20:08:44.575'),(7,'sales_orders','export','Xuất dữ liệu đơn bán','Xuất file Excel đơn hàng bán','2026-11-25 20:08:44.579'),(8,'purchase_orders','view','Xem đơn mua hàng (PO)','Xem danh sách và chi tiết đơn đặt mua từ NCC','2026-11-25 20:08:44.584'),(9,'purchase_orders','create','Lập đơn mua hàng (PO)','Tạo đơn đặt hàng mua gửi nhà cung cấp','2026-11-25 20:08:44.588'),(10,'purchase_orders','send','Gửi duyệt / Gửi PO','Chốt và gửi đơn đặt hàng mua lên Admin phê duyệt','2026-11-25 20:08:44.593'),(11,'purchase_orders','receive','Nhập kho mua hàng','Nhận hàng từ chuyến xe NCC về kho','2026-11-25 20:08:44.598'),(12,'purchase_orders','discrepancy','Xử lý lệch thừa/thiếu','Lập và duyệt biên bản chênh lệch nhập hàng','2026-11-25 20:08:44.602'),(13,'purchase_orders','cancel','Hủy đơn mua hàng','Hủy đơn mua hàng','2026-11-25 20:08:44.606'),(14,'purchase_orders','export','Xuất dữ liệu đơn mua','Xuất file Excel đơn mua hàng','2026-11-25 20:08:44.610'),(15,'inventory','view','Xem tồn kho (RPT083, FEFO)','Xem số lượng tồn theo lô, date và hạn dùng','2026-11-25 20:08:44.614'),(16,'inventory','adjust','Điều chỉnh tồn kho','Cân đối tăng/giảm tồn kho','2026-11-25 20:08:44.619'),(17,'inventory','export','Xuất báo cáo tồn kho','Xuất Excel báo cáo tồn kho RPT083','2026-11-25 20:08:44.624'),(18,'inventory_counts','view','Xem phiếu kiểm kê kho','Xem danh sách và chi tiết các đợt kiểm kê','2026-11-25 20:08:44.629'),(19,'inventory_counts','create','Tạo đợt kiểm kê kho','Mở đợt kiểm kê định kỳ hoặc đột xuất','2026-11-25 20:08:44.635'),(20,'inventory_counts','count','Nhập số lượng đếm thực tế','Thủ kho nhập số lượng tồn thực tế đếm được','2026-11-25 20:08:44.640'),(21,'inventory_counts','submit','Gửi duyệt phiếu kiểm kê','Nộp biên bản kiểm kê lên cấp thẩm quyền','2026-11-25 20:08:44.646'),(22,'inventory_counts','approve','Duyệt phiếu kiểm kê (Admin)','Cấp Admin phê duyệt chốt cân đối tồn kho','2026-11-25 20:08:44.651'),(23,'inventory_counts','export','Xuất biên bản kiểm kê','Xuất file Excel biên bản kiểm kê','2026-11-25 20:08:44.656'),(24,'delivery_trips','view','Xem chuyến xe & điều phối','Xem danh sách chuyến xe và trạng thái giao hàng','2026-11-25 20:08:44.660'),(25,'delivery_trips','dispatch','Lập chuyến & Phân bổ xe','Gán đơn hàng vào chuyến xe, điều phối tài xế','2026-11-25 20:08:44.666'),(26,'delivery_trips','deliver','Xác nhận giao hàng (Tài xế)','Cập nhật giao thành công, trả hàng hoặc thu tiền','2026-11-25 20:08:44.670'),(27,'delivery_trips','close','Đóng & Quyết toán chuyến xe','Chốt chuyến xe khi xe hoàn tất về kho','2026-11-25 20:08:44.675'),(28,'master_data','view','Xem danh mục chung','Xem sản phẩm, khách hàng, nhà cung cấp, kho','2026-11-25 20:08:44.679'),(29,'master_data','manage','Quản lý danh mục','Thêm, sửa thông tin sản phẩm, khách hàng, nhà cung cấp','2026-11-25 20:08:44.683'),(30,'master_data','approve_sample','Duyệt thương mại hóa hàng mẫu (Admin)','Admin duyệt đưa hàng mẫu vào kinh doanh thương mại','2026-11-25 20:08:44.687'),(31,'reports_finance','view','Xem báo cáo PnL & Doanh số','Xem báo cáo lãi lỗ PnL, báo cáo doanh số RPT057','2026-11-25 20:08:44.691'),(32,'reports_finance','export','Xuất báo cáo tài chính','Tải file Excel các báo cáo tổng hợp','2026-11-25 20:08:44.696'),(33,'users_roles','manage','Quản lý Người dùng & Phân quyền','Tạo tài khoản, gán vai trò và thiết lập ma trận quyền','2026-11-25 20:08:44.700'),(34,'distributors','manage','Quản lý Nhà phân phối (Admin)','Thêm/sửa/khóa đại lý NPP trực thuộc công ty chủ quản','2026-11-29 13:26:20.751'),(35,'promotions','manage','Quản trị & Ban hành công văn KM (Admin)','Tạo khuyến mãi và gửi công văn khuyến mãi xuống các NPP','2026-11-29 13:26:20.758'),(36,'promotions','claim','Thu hồi khuyến mãi (NPP)','Lập phiếu thu hồi tiền và hàng khuyến mãi đã ứng trước (ngày 01-10 tháng sau)','2026-11-29 13:26:20.764'),(37,'promotions','approve_claim','Duyệt thu hồi khuyến mãi (Admin)','Phê duyệt phiếu thu hồi khuyến mãi của NPP để khấu trừ vào PO','2026-11-29 13:26:20.769'),(38,'purchase_orders','approve','Duyệt đơn mua hàng PO (Admin)','Công ty chủ quản phê duyệt hoặc từ chối đơn đặt hàng PO của NPP','2026-11-29 14:07:27.255');
/*!40000 ALTER TABLE `permissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `product_categories`
--

DROP TABLE IF EXISTS `product_categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `product_categories` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `parent_id` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `product_categories_parent_id_fkey` (`parent_id`),
  CONSTRAINT `product_categories_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `product_categories` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_categories`
--

LOCK TABLES `product_categories` WRITE;
/*!40000 ALTER TABLE `product_categories` DISABLE KEYS */;
INSERT INTO `product_categories` VALUES (1,'Mì Ăn Liền & Phở',NULL),(2,'Xúc Xích & Đồ Ăn Tiện Lợi',NULL),(3,'Nước Mắm & Nước Chấm',NULL),(4,'Gia Vị & Nước Xốt',NULL),(5,'Cà Phê & Thức Uống',NULL);
/*!40000 ALTER TABLE `product_categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `product_sample_allocations`
--

DROP TABLE IF EXISTS `product_sample_allocations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `product_sample_allocations` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `product_id` bigint NOT NULL,
  `retailer_id` bigint NOT NULL,
  `allocated_qty` int NOT NULL DEFAULT '1',
  `received_date` datetime(3) DEFAULT NULL,
  `tested_count` int NOT NULL DEFAULT '0',
  `liked_count` int NOT NULL DEFAULT '0',
  `store_preorder_qty` int NOT NULL DEFAULT '0',
  `feedback_notes` text COLLATE utf8mb4_unicode_ci,
  `status` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ALLOCATED',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `product_sample_allocations_product_id_retailer_id_key` (`product_id`,`retailer_id`),
  KEY `product_sample_allocations_retailer_id_fkey` (`retailer_id`),
  CONSTRAINT `product_sample_allocations_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `product_sample_allocations_retailer_id_fkey` FOREIGN KEY (`retailer_id`) REFERENCES `retailers` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_sample_allocations`
--

LOCK TABLES `product_sample_allocations` WRITE;
/*!40000 ALTER TABLE `product_sample_allocations` DISABLE KEYS */;
/*!40000 ALTER TABLE `product_sample_allocations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `products`
--

DROP TABLE IF EXISTS `products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `products` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `sku` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `category_id` bigint DEFAULT NULL,
  `unit` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'THÙNG',
  `retail_unit` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `product_type` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `std_sku` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `std_sku_name` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `group_std_sku` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `conversion_rate` int NOT NULL DEFAULT '1',
  `base_price` decimal(14,2) NOT NULL DEFAULT '0.00',
  `weight_kg` decimal(8,2) DEFAULT '10.00',
  `image_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `retail_image_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL,
  `rejection_reason` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  UNIQUE KEY `products_sku_key` (`sku`),
  KEY `products_category_id_fkey` (`category_id`),
  CONSTRAINT `products_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `product_categories` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=146 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `products`
--

LOCK TABLES `products` WRITE;
/*!40000 ALTER TABLE `products` DISABLE KEYS */;
INSERT INTO `products` VALUES (1,'00CF00080','Cà phê Wake up Mekong 12bịch x 6dây x 10stick x 18gr_Inactive',5,'THÙNG','Bịch','FG','0087','Instant Coffee Vinacafe Hòa tan đen 25kg','Cà Phê Wake-up',12,265000.00,10.00,'/images/products/coffee.jpg','/images/products/coffee.jpg',1,'2026-11-25 20:08:45.329','2026-11-25 20:09:28.814',NULL),(2,'00CF00080Z','Cà phê Wake up Mekong 12bịch x 6dây x 10stick x 18gr',5,'THÙNG','Bịch','FG','0087','Instant Coffee Vinacafe Hòa tan đen 25kg','Cà Phê Wake-up',12,265000.00,10.00,'/images/products/coffee.jpg','/images/products/coffee.jpg',0,'2026-11-25 20:08:45.387','2026-11-25 20:09:28.824',NULL),(3,'01PH00075','Phở Bò CHIN-SU Story 30gói x 80gr',1,'thu','Goi','FG','4081','Instant Rice base Chinsu Story phở gói bò 80gr','Phở Story',30,8000.00,10.00,'/images/products/pho_bo.jpg','/images/products/pho_bo.jpg',1,'2026-11-25 20:08:45.443','2026-11-25 20:09:28.830',NULL),(4,'02KK00313','Mì Kokomi Tôm chua cay 30gói x 65gr',1,'Thu','Goi','FG','0062','Instant Noodle Kokomi 65 gói tôm 30 65gr','Mì Kokomi 65',30,2733.33,10.00,'/images/products/kokomi_tom.jpg','/images/products/kokomi_tom.jpg',1,'2026-11-25 20:08:45.465','2026-11-25 20:09:28.836',NULL),(5,'02KK00313Z','DB_Mì Kokomi Tôm chua cay 30gói x 65gr',1,'Thu','Goi','FG','0062','Instant Noodle Kokomi 65 gói tôm 30 65gr','Mì Kokomi 65',30,2733.33,10.00,'/images/products/kokomi_tom.jpg','/images/products/kokomi_tom.jpg',0,'2026-11-25 20:08:45.584','2026-11-25 20:09:28.842',NULL),(6,'02KK00314','Mì Kokomi Tôm chua cay 100gói x 65gr',1,'Thu','Goi','FG','0245','Instant Noodle Kokomi 65 gói tôm 100 65gr','Mì Kokomi 65',100,2340.00,10.00,'/images/products/kokomi_tom.jpg','/images/products/kokomi_tom.jpg',1,'2026-11-25 20:08:45.608','2026-11-25 20:09:28.848',NULL),(7,'02KK00321','Mì Kokomi Đại hộp Tôm chua cay 24hộp x 65gr',1,'Thu','Hop','FG','0868','Instant Noodle Kokomi 65 ly tôm 65gr','Mì Kokomi Ly',24,5833.33,10.00,'/images/products/kokomi_tom.jpg','/images/products/kokomi_tom.jpg',1,'2026-11-25 20:08:45.655','2026-11-25 20:09:28.856',NULL),(8,'02KK00360','Mì Kokomi Đại 90 Tôm chua cay MN 30gói x 90gr',1,'Thu','Goi','FG','0958','Instant Noodle Kokomi 90 gói tôm 90gr','Mì Kokomi Đại 90',30,3833.33,10.00,'/images/products/kokomi_tom.jpg','/images/products/kokomi_tom.jpg',1,'2026-11-25 20:08:45.682','2026-11-25 20:09:28.863',NULL),(9,'02KK00414','Mì Kokomi Đại trộn một gói rưỡi Thái chua cay 30gói x 134gr',1,'Thu','Goi','FG','3905','Instant Noodle Kokomi 1.5 trộn gói Thái chua cay 134gr','Mì trộn Kokomi Đại',30,8836.67,10.00,'/images/products/omachi_spaghetti.jpg','/images/products/omachi_spaghetti.jpg',0,'2026-11-25 20:08:45.882','2026-11-25 20:09:28.870',NULL),(10,'02KK00420','Mì Kokomi Đại 90 Sườn hành phi 30gói x 90gr',1,'Thu','Goi','FG','4006','Instant Noodle Kokomi 90 gói sườn hành phi 90gr','Mì Kokomi Đại 90',30,3833.33,10.00,'/images/products/kokomi_tom.jpg','/images/products/kokomi_tom.jpg',1,'2026-11-25 20:08:45.912','2026-11-25 20:09:28.876',NULL),(11,'02KK00429','Mì Kokomi Pro bò kim chi 30gói x 75gr',1,'Thu','Goi','FG','4227','Instant Noodle Kokomi Pro gói bò kim chi 75gr','Mì Kokomi Pro',30,3666.67,10.00,'/images/products/kokomi_tom.jpg','/images/products/kokomi_tom.jpg',0,'2026-11-25 20:08:45.941','2026-11-25 20:09:28.881',NULL),(12,'02KK00439','Mì xào Kokomi Đại 90 vị hải sản cay tê 30gói x 95gr',1,'Thu','Goi','FG','4439','Instant Noodle Kokomi 90 trộn gói hải sản cay tê 95gr','Mì trộn Kokomi Đại 90',30,3833.33,10.00,'/images/products/omachi_spaghetti.jpg','/images/products/omachi_spaghetti.jpg',1,'2026-11-25 20:08:46.025','2026-11-25 20:09:28.889',NULL),(13,'02KK00440','Mì xào Kokomi Đại 90 vị bò xốt cà 30gói x 95gr',1,'Thu','Goi','FG','4440','Instant Noodle Kokomi 90 trộn gói bò xốt cà 95gr','Mì trộn Kokomi Đại 90',30,3833.33,10.00,'/images/products/omachi_spaghetti.jpg','/images/products/omachi_spaghetti.jpg',1,'2026-11-25 20:08:46.109','2026-11-25 20:09:28.895',NULL),(14,'02KK00460','Mì Komi 60 tôm 30gói x 60gr',1,'Thu','Goi','FG','4562','Instant Noodle Komi 60 gói tôm 60gr','Mì Komi 60',30,2000.00,10.00,'/images/products/kokomi_tom.jpg','/images/products/kokomi_tom.jpg',1,'2026-11-25 20:08:46.172','2026-11-25 20:09:28.903',NULL),(15,'02KK00463','Mì Komi xốt kiểu Thái 24ly x 60gr',1,'Thu','Ly','FG','4581','Instant Noodle Komi 60 ly xốt kiểu Thái 60gr','Mì Komi Ly',24,5833.33,10.00,'/images/products/kokomi_tom.jpg','/images/products/kokomi_tom.jpg',1,'2026-11-25 20:08:46.281','2026-11-25 20:09:28.908',NULL),(16,'02KK00465','Mì Komi tôm trộn cay 24ly x 60gr',1,'Thu','Ly','FG','4583','Instant Noodle Komi 60 ly tôm trộn cay 60gr','Mì trộn Komi Ly',24,5833.33,10.00,'/images/products/omachi_spaghetti.jpg','/images/products/omachi_spaghetti.jpg',1,'2026-11-25 20:08:46.395','2026-11-25 20:09:28.914',NULL),(17,'02KK00476','Mì Kokomi Tôm chua cay KM 3gói - 30gói x 65gr',1,'Thu','Goi','FG','0062','Instant Noodle Kokomi 65 gói tôm 30 65gr','Mì Kokomi 65',30,2586.67,10.00,'/images/products/kokomi_tom.jpg','/images/products/kokomi_tom.jpg',1,'2026-11-25 20:08:46.419','2026-11-25 20:09:28.920',NULL),(18,'02KK00481','Mì Kokomi 75 hương vị tôm chua cay chanh ớt 30gói x 75gr',1,'Thu','Goi','FG','4771','Instant Noodle Kokomi 75 gói tôm chua cay chanh ớt 75gr','Mì Kokomi 75',30,3600.00,10.00,'/images/products/kokomi_tom.jpg','/images/products/kokomi_tom.jpg',1,'2026-11-25 20:08:46.569','2026-11-25 20:09:28.926',NULL),(19,'02KK00483','Mì Kokomi 75 hương vị canh chua hải sản 30gói x 75gr',1,'Thu','Goi','FG','4772','Instant Noodle Kokomi 75 gói canh chua hải sản 75gr','Mì Kokomi 75',30,3600.00,10.00,'/images/products/kokomi_tom.jpg','/images/products/kokomi_tom.jpg',1,'2026-11-25 20:08:46.624','2026-11-25 20:09:28.933',NULL),(20,'02KK00485','Mì Kokomi Tôm chua cay 33gói x 65gr',1,'Thu','Goi','FG','0062','Instant Noodle Kokomi 65 gói tôm 30 65gr','Mì Kokomi 65',33,2484.85,10.00,'/images/products/kokomi_tom.jpg','/images/products/kokomi_tom.jpg',1,'2026-11-25 20:08:46.650','2026-11-25 20:09:28.939',NULL),(23,'02OM00338','Mì dinh dưỡng khoai tây Omachi Sườn hầm ngũ quả 30gói x 80gr',1,'Thu','Goi','FG','0058','Instant Noodle Omachi Core gói sườn 80gr','Mì Omachi Gói',30,7500.00,10.00,'/images/products/omachi_suon.jpg','/images/products/omachi_suon.jpg',1,'2026-11-25 20:08:46.731','2026-11-25 20:09:28.946',NULL),(24,'02OM00447','Mì Omachi trộn xốt Spaghetti 12tô x 105gr',1,'Thu','Hop','FG','1210','Instant Noodle Omachi trộn tô xốt spaghetti 105gr','Mì trộn Omachi Tô',12,13000.00,10.00,'/images/products/omachi_spaghetti.jpg','/images/products/omachi_spaghetti.jpg',1,'2026-11-25 20:08:46.831','2026-11-25 20:09:28.952',NULL),(25,'02OM00618','Mì dinh dưỡng khoai tây Omachi mì trộn xốt Spaghetti 30gói x 90gr',1,'Thu','Goi','FG','3490','Instant Noodle Omachi trộn gói spaghetti bò 90gr','Mì trộn Omachi',30,8000.00,10.00,'/images/products/omachi_spaghetti.jpg','/images/products/omachi_spaghetti.jpg',1,'2026-11-25 20:08:46.852','2026-11-25 20:09:28.958',NULL),(26,'02OM00770','Mì dinh dưỡng khoai tây Omachi xốt Bò hầm 30gói x 81gr',1,'Thu','Goi','FG','4347','Instant Noodle Omachi Core gói bò 81gr','Mì Omachi Gói',30,7500.00,10.00,'/images/products/omachi_bo_ham.jpg','/images/products/omachi_bo_ham.jpg',1,'2026-11-25 20:08:46.952','2026-11-25 20:09:28.964',NULL),(27,'02OM00770Z','DB_Mì dinh dưỡng khoai tây Omachi xốt Bò hầm 30gói x 81gr',1,'Thu','Goi','FG','4347','Instant Noodle Omachi Core gói bò 81gr','Mì Omachi Gói',30,7500.00,10.00,'/images/products/omachi_bo_ham.jpg','/images/products/omachi_bo_ham.jpg',1,'2026-11-25 20:08:47.095','2026-11-25 20:09:28.971',NULL),(28,'02OM00771','Mì dinh dưỡng khoai tây Omachi hương vị lẩu tôm càng 30gói x 80gr',1,'Thu','Goi','FG','4355','Instant Noodle Omachi Core gói lẩu tôm càng 80gr','Mì Omachi Gói',30,7500.00,10.00,'/images/products/omachi_suon.jpg','/images/products/omachi_suon.jpg',1,'2026-11-25 20:08:47.118','2026-11-25 20:09:28.977',NULL),(29,'02OM00772','Mì dinh dưỡng khoai tây Omachi hương vị lẩu bắp bò riêu cua 30gói x 80gr',1,'Thu','Goi','FG','3943','Instant Noodle Omachi Core gói lẩu bắp bò riêu cua 80gr','Mì Omachi Gói',30,7500.00,10.00,'/images/products/omachi_bo_ham.jpg','/images/products/omachi_bo_ham.jpg',1,'2026-11-25 20:08:47.192','2026-11-25 20:09:28.984',NULL),(30,'02OM00773','Mì dinh dưỡng khoai tây Omachi hương vị lẩu tôm càng 18tô x 92gr',1,'Thu','Hop','FG','4356','Instant Noodle Omachi tô lẩu tôm càng 92gr','Mì Omachi Tô',18,12000.00,10.00,'/images/products/omachi_suon.jpg','/images/products/omachi_suon.jpg',1,'2026-11-25 20:08:47.217','2026-11-25 20:09:28.990',NULL),(31,'02OM00774','Mì dinh dưỡng khoai tây Omachi Sườn hầm ngũ quả 18tô x 96gr',1,'Thu','Hop','FG','4368','Instant Noodle Omachi tô sườn 96gr','Mì Omachi Tô',18,12000.00,10.00,'/images/products/omachi_suon.jpg','/images/products/omachi_suon.jpg',1,'2026-11-25 20:08:47.240','2026-11-25 20:09:28.997',NULL),(32,'02OM00775','Mì dinh dưỡng khoai tây Omachi xốt Bò hầm 18tô x 93gr',1,'Thu','Hop','FG','1187','Instant Noodle Omachi tô bò 93gr','Mì Omachi Tô',18,12000.00,10.00,'/images/products/omachi_bo_ham.jpg','/images/products/omachi_bo_ham.jpg',1,'2026-11-25 20:08:47.263','2026-11-25 20:09:29.004',NULL),(33,'02OM00778','Mì Omachi bắp bò hầm dưa chua 30gói x 125gr',1,'Thu','Goi','FG','4389','Instant Noodle Omachi 102 gói bắp bò hầm dưa chua 125gr','Mì Omachi Premium',30,10700.00,10.00,'/images/products/omachi_bo_ham.jpg','/images/products/omachi_bo_ham.jpg',1,'2026-11-25 20:08:47.330','2026-11-25 20:09:29.012',NULL),(34,'02OM00781','Mì dinh dưỡng khoai tây Omachi xốt Bò hầm KM 2gói - 30gói x 81gr',1,'Thu','Goi','FG','4347','Instant Noodle Omachi Core gói bò 81gr','Mì Omachi Gói',30,7500.00,10.00,'/images/products/omachi_bo_ham.jpg','/images/products/omachi_bo_ham.jpg',1,'2026-11-25 20:08:47.354','2026-11-25 20:09:29.019',NULL),(35,'02OM00785','Mì dinh dưỡng khoai tây Omachi trộn thịt xiên nướng 12tô x 104gr',1,'Thu','Hop','FG','4465','Instant Noodle Omachi trộn tô thịt xiên nướng 104gr','Mì trộn Omachi Tô',12,13000.00,10.00,'/images/products/omachi_spaghetti.jpg','/images/products/omachi_spaghetti.jpg',1,'2026-11-25 20:08:47.381','2026-11-25 20:09:29.027',NULL),(36,'02OM00809','Mì Omachi lẩu cầm tay hương vị lẩu nghêu nấm rong biển 24ly x 63gr',1,'Thu','Ly','FG','4506','Instant Noodle Omachi Lẩu cầm tay ly lẩu nghêu nấm rong biển 63gr','Mì Omachi Ly lẩu cầm tay',24,10708.33,10.00,'/images/products/omachi_bo_ham.jpg','/images/products/omachi_bo_ham.jpg',1,'2026-11-25 20:08:47.402','2026-11-25 20:09:29.034',NULL),(43,'02OM00857','Mì dinh dưỡng khoai tây Omachi xốt Bò hầm 24ly x 69gr',1,'Thu','Ly','FG','4574','Instant Noodle Omachi ly bò 69gr','Mì Omachi Ly',24,9500.00,10.00,'/images/products/omachi_bo_ham.jpg','/images/products/omachi_bo_ham.jpg',1,'2026-11-25 20:08:47.555','2026-11-25 20:09:29.041',NULL),(44,'02OM00858','Mì dinh dưỡng khoai tây Omachi Sườn hầm ngũ quả 24ly x 70gr',1,'Thu','Ly','FG','4575','Instant Noodle Omachi ly sườn 70gr','Mì Omachi Ly',24,9500.00,10.00,'/images/products/omachi_suon.jpg','/images/products/omachi_suon.jpg',1,'2026-11-25 20:08:47.645','2026-11-25 20:09:29.048',NULL),(45,'02OM00859','Mì dinh dưỡng khoai tây Omachi hương vị lẩu tôm càng 24ly x 67gr',1,'Thu','Ly','FG','4576','Instant Noodle Omachi ly lẩu tôm càng 67gr','Mì Omachi Ly',24,9500.00,10.00,'/images/products/omachi_suon.jpg','/images/products/omachi_suon.jpg',1,'2026-11-25 20:08:47.693','2026-11-25 20:09:29.057',NULL),(46,'02OM00860','Mì khoai tây Omachi xốt Bò hầm (có thịt) 24ly x 113gr',1,'Thu','Ly','FG','0846','Instant Noodle Omachi ly thịt bò 113gr','Mì Omachi Ly Thịt',24,15000.00,10.00,'/images/products/omachi_bo_ham.jpg','/images/products/omachi_bo_ham.jpg',1,'2026-11-25 20:08:47.718','2026-11-25 20:09:29.063',NULL),(47,'02OM00861','Mì khoai tây Omachi Sườn hầm ngũ quả (có thịt) 24ly x 115gr',1,'Thu','Ly','FG','3569','Instant Noodle Omachi ly thịt sườn 115gr','Mì Omachi Ly Thịt',24,15000.00,10.00,'/images/products/omachi_suon.jpg','/images/products/omachi_suon.jpg',1,'2026-11-25 20:08:47.742','2026-11-25 20:09:29.070',NULL),(48,'02OM00862','Mì khoai tây Omachi hương vị lẩu tôm càng (có thịt) 24ly x 112gr',1,'Thu','Ly','FG','4578','Instant Noodle Omachi ly thịt lẩu tôm càng 112gr','Mì Omachi Ly Thịt',24,15000.00,10.00,'/images/products/omachi_suon.jpg','/images/products/omachi_suon.jpg',1,'2026-11-25 20:08:47.764','2026-11-25 20:09:29.078',NULL),(52,'02OM00897','Mì Omachi quán xá Châu Á bò Đài Loan 12hộp x 95gr',1,'Thu','Hop','FG','4674','Instant Noodle Omachi quán xá Châu Á hộp bò Đài Loan 95gr','Mì Omachi quán xá Châu Á',12,24000.00,10.00,'/images/products/omachi_suon.jpg','/images/products/omachi_suon.jpg',1,'2026-11-25 20:08:47.857','2026-11-25 20:09:29.084',NULL),(53,'02OM00898','Mì Omachi quán xá Châu Á tomyum BangKok 12hộp x 96gr',1,'Thu','Hop','FG','4678','Instant Noodle Omachi quán xá Châu Á hộp tomyum BangKok 96gr','Mì Omachi quán xá Châu Á',12,24000.00,10.00,'/images/products/omachi_suon.jpg','/images/products/omachi_suon.jpg',1,'2026-11-25 20:08:47.883','2026-11-25 20:09:29.090',NULL),(54,'02OM00899','Mì Omachi quán xá Châu Á trộn vịt quay Bắc Kinh 12hộp x 93gr',1,'Thu','Hop','FG','4676','Instant Noodle Omachi quán xá Châu Á hộp trộn vịt quay Bắc Kinh 93gr','Mì Omachi quán xá Châu Á',12,24000.00,10.00,'/images/products/omachi_suon.jpg','/images/products/omachi_suon.jpg',1,'2026-11-25 20:08:47.931','2026-11-25 20:09:29.096',NULL),(55,'02OM00904','Mì Omachi quán xá Châu Á trứng cà chua Hong Kong 12hộp x 104gr',1,'Thu','Hop','FG','4675','Instant Noodle Omachi quán xá Châu Á hộp trứng cà chua Hong Kong 104gr','Mì Omachi quán xá Châu Á',12,24000.00,10.00,'/images/products/omachi_suon.jpg','/images/products/omachi_suon.jpg',1,'2026-11-25 20:08:47.954','2026-11-25 20:09:29.101',NULL),(56,'02OM00905','Mì Omachi quán xá Châu Á miso hải sản Nhật Bản 12hộp x 96gr',1,'Thu','Hop','FG','4679','Instant Noodle Omachi quán xá Châu Á hộp miso hải sản Nhật Bản 96gr','Mì Omachi quán xá Châu Á',12,24000.00,10.00,'/images/products/omachi_suon.jpg','/images/products/omachi_suon.jpg',1,'2026-11-25 20:08:47.981','2026-11-25 20:09:29.106',NULL),(58,'02OM00940','Mì khoai tây Omachi trộn cua xốt ớt 12tô x 96gr',1,'Thu','Hop','FG','4793','Instant Noodle Omachi trộn tô cua xốt ớt 96gr','Mì trộn Omachi Tô',12,13000.00,10.00,'/images/products/omachi_spaghetti.jpg','/images/products/omachi_spaghetti.jpg',1,'2026-11-25 20:08:48.051','2026-11-25 20:09:29.112',NULL),(59,'02OM00941','Mì Omachi cua xốt ớt 24gói x 126gr',1,'Thu','Goi','FG','4786','Cooking Noodle Omachi Cooking thần ớt gói cua xốt ớt 126gr','Mì nấu Omachi',24,10666.67,10.00,'/images/products/omachi_spaghetti.jpg','/images/products/omachi_spaghetti.jpg',1,'2026-11-25 20:08:48.103','2026-11-25 20:09:29.118',NULL),(60,'02OM00941Z','DB_Mì Omachi cua xốt ớt 24gói x 126gr',1,'Thu','Goi','FG','4786','Cooking Noodle Omachi Cooking thần ớt gói cua xốt ớt 126gr','Mì nấu Omachi',24,10666.67,10.00,'/images/products/omachi_spaghetti.jpg','/images/products/omachi_spaghetti.jpg',1,'2026-11-25 20:08:48.148','2026-11-25 20:09:29.124',NULL),(61,'02XX00090','Xúc xích tiệt trùng Ponnie vị Heo 20gói x 5cây x 35gr',2,'Thu','Goi','FG','0966','Xúc xích tiệt trùng Ponnie mainstream 35gr','Xúc xích Ponnie',20,16400.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.169','2026-11-25 20:09:29.129',NULL),(62,'02XX00116','Xúc xích tiệt trùng Ponnie vị bò 20gói x 5cây x 35gr',2,'Thu','Goi','FG','2245','Xúc xích tiệt trùng Ponnie mainstream bò 35gr','Xúc xích Ponnie',20,16400.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.290','2026-11-25 20:09:29.135',NULL),(63,'02XX00132','Xúc xích tiệt trùng Ponnie vị Heo (MT) 20gói x 4cây x 70gr',2,'Thu','Goi','FG','3128','Xúc xích tiệt trùng Ponnie mainstream heo 70gr','Xúc xích Ponnie',20,28000.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.320','2026-11-25 20:09:29.141',NULL),(64,'02XX00150','Xúc xích tiệt trùng Ponnie vị Heo 20gói x 5cây x 19gr',2,'Thu','Goi','FG','3920','Xúc xích tiệt trùng Ponnie mainstream vị heo 19gr','Xúc xích Ponnie',20,8000.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.350','2026-11-25 20:09:29.146',NULL),(65,'02XX00167','Hotdog Ponnie giòn ăn liền vị cay 4hộp x 20gói x 28gr',2,'Thu','Hop','FG','4015','Xúc xích thanh trùng Ponnie Hotdog cay 28gr','Hotdog Ponnie',4,95000.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.379','2026-11-25 20:09:29.153',NULL),(66,'02XX00168','Hotdog Ponnie giòn ăn liền vị bắp 4hộp x 20gói x 28gr',2,'Thu','Hop','FG','4016','Xúc xích thanh trùng Ponnie Hotdog bắp 28gr','Hotdog Ponnie',4,95000.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.442','2026-11-25 20:09:29.158',NULL),(67,'02XX00194','Xúc xích tiệt trùng Heo cao bồi Cuốn cuốn rong biển 20gói x (3cây x 13gr + 1gói xốt 5.5gr + 1gói rong biển 2gr + 1gói hạt giòn 2gr)',2,'Thu','Goi','FG','4240','Xúc xích tiệt trùng Heo cao bồi Cuốn cuốn rong biển 13gr','Xúc Xích Cao Bồi Cuốn Cuốn',20,12700.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.472','2026-11-25 20:09:29.165',NULL),(68,'02XX00200','Hotdog Ponnie giòn ăn liền vị sườn nướng 4hộp x 20gói x 28gr',2,'Thu','Hop','FG','4329','Xúc xích thanh trùng Ponnie Hotdog sườn nướng 28gr','Hotdog Ponnie',4,95000.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.498','2026-11-25 20:09:29.173',NULL),(69,'02XX00203','Xúc xích tiệt trùng Heo cao bồi nhân phô mai vị bắp 12túi x 15cây x 32gr',2,'Thu','Tui','FG','4381','Xúc xích tiệt trùng Heo cao bồi doubling nhân phô mai vị bắp 32gr','Xúc Xích Cao Bồi',12,61500.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.523','2026-11-25 20:09:29.180',NULL),(70,'02XX00205','Xúc xích tiệt trùng Heo cao bồi nhân phô mai 12túi x 15cây x 32gr',2,'Thu','Tui','FG','4382','Xúc xích tiệt trùng Heo cao bồi doubling nhân phô mai 32gr','Xúc Xích Cao Bồi',12,61500.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.553','2026-11-25 20:09:29.187',NULL),(71,'02XX00215','Hotdog Ponnie giòn ăn liền sụn vị BBQ 4hộp x 20gói x 20gr',2,'Thu','Hop','FG','4487','Xúc xích thanh trùng Ponnie Hotdog sụn vị BBQ 20gr','Hotdog Ponnie',4,75600.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.605','2026-11-25 20:09:29.195',NULL),(72,'02XX00223','Xúc xích tiệt trùng Heo cao bồi xốt spagetti 48ly x (3cây x 13gr + 1gói xốt 12gr)',2,'Thu','Ly','FG','3976','Xúc xích tiệt trùng Heo cao bồi xốt spaghetti 13gr','Xúc Xích Cao Bồi Xốt Lắc',48,8386.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.632','2026-11-25 20:09:29.203',NULL),(73,'02XX00225','Xúc xích tiệt trùng Heo cao bồi xốt tôm sữa 48ly x (3cây x 13gr + 1gói xốt 12gr + 1gói hạt giòn 1.5gr)',2,'Thu','Ly','FG','3978','Xúc xích tiệt trùng Heo cao bồi xốt tôm sữa 13gr','Xúc Xích Cao Bồi Xốt Lắc',48,8386.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.688','2026-11-25 20:09:29.211',NULL),(74,'02XX00226','Xúc xích tiệt trùng Heo cao bồi lắc phô mai bắp bơ 48ly x (3cây x 13gr + 1gói lắc 3gr)',2,'Thu','Ly','FG','3979','Xúc xích tiệt trùng Heo cao bồi lắc phô mai bắp bơ 13gr','Xúc Xích Cao Bồi Xốt Lắc',48,8386.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.720','2026-11-25 20:09:29.219',NULL),(75,'02XX00227','Xúc xích tiệt trùng Heo cao bồi xốt trứng muối 48ly x (3cây x 13gr + 1gói xốt 9gr)',2,'Thu','Ly','FG','3980','Xúc xích tiệt trùng Heo cao bồi xốt trứng muối cay 13gr','Xúc Xích Cao Bồi Xốt Lắc',48,8386.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.751','2026-11-25 20:09:29.228',NULL),(76,'02XX00229','Xúc xích dinh dưỡng Bin & Bon thịt Heo 20gói x 6cây x 35gr',2,'Thu','Goi','FG','4571','Xúc xích tiệt trùng Ponnie Bin & Bon heo 35gr','Xúc xích Ponnie Bin & Bon',20,14000.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.782','2026-11-25 20:09:29.235',NULL),(77,'02XX00238','Hotdog Ponnie giòn ăn liền vị phô mai bắp 4hộp x 20gói x 20gr',2,'Thu','Hop','FG','4641','Xúc xích thanh trùng Ponnie Hotdog phô mai bắp 20gr','Hotdog Ponnie',4,75600.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.813','2026-11-25 20:09:29.243',NULL),(78,'02XX00244','Xúc xích tiệt trùng Heo cao bồi Rong biển cuốn thanh hải sản 20gói x (3cây x 13gr + 1gói xốt 5.5gr + 1gói rong biển 2gr + 1gói gạo lứt 2gr)',2,'Thu','Goi','FG','4691','Xúc xích tiệt trùng Heo cao bồi Cuốn cuốn rong biển 27gr','Xúc Xích Cao Bồi Cuốn Cuốn',20,12700.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.874','2026-11-25 20:09:29.251',NULL),(79,'02XX00252','Xúc xích Heo cao bồi xì xèo xốt phô mai bắp bơ thơm béo 6hộp x 10gói x 30gr + 1gói sốt 6gr + 1gói kẹo nổ 2gr',2,'Thu','Goi','FG','4698','Xúc xích thanh trùng Heo cao bồi xì xèo xốt phô mai bắp bơ 30gr','Xúc xích Heo cao bồi xì xèo',60,8000.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.960','2026-11-25 20:09:29.259',NULL),(80,'02XX00253','Xúc xích Heo cao bồi xì xèo xốt me chua ngọt 6hộp x 10gói x 30gr + 1gói sốt 6gr + 1gói kẹo nổ 2gr',2,'Thu','Goi','FG','4699','Xúc xích thanh trùng Heo cao bồi xì xèo xốt me chua ngọt 30gr','Xúc xích Heo cao bồi xì xèo',60,8000.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:48.986','2026-11-25 20:09:29.267',NULL),(81,'02XX00267','Xúc xích tiệt trùng Ponnie Thịt phô mai 4hộp x 12cây x 45gr',2,'Thu','Hop','FG','1237','Xúc xích tiệt trùng Ponnie doubling thịt phô mai 45gr','Xúc xích Ponnie Cao Cấp',4,96000.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:49.046','2026-11-25 20:09:29.275',NULL),(82,'02XX00275','Xúc xích tiệt trùng Ponnie Bin & Bon thịt heo 8ca x 50cây x 19gr',2,'Thu','Ca','FG','4819','Xúc xích tiệt trùng Ponnie Bin & Bon heo ca 19gr','Xúc xích Ponnie Bin & Bon',8,70000.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:49.075','2026-11-25 20:09:29.283',NULL),(83,'02XX00281','Xúc xích tiệt trùng Ponnie cay vị ớt 48cây x 120gr',2,'Thu','Cay','FG','4784','Xúc xích tiệt trùng Ponnie cay vị ớt 120gr','Xúc xích Ponnie',48,12600.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:49.149','2026-11-25 20:09:29.290',NULL),(84,'02XX00282','Xúc xích tiệt trùng Ponnie vị heo 48cây x 120gr',2,'Thu','Cay','FG','4785','Xúc xích tiệt trùng Ponnie cay vị heo 120gr','Xúc xích Ponnie',48,12600.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:49.171','2026-11-25 20:09:29.297',NULL),(85,'02XX00287','Xúc xích tiệt trùng Heo cao bồi lắc phô mai 48ly x (3cây x 13gr + 1gói lắc 3.2gr) - Hanger',2,'Thu','Ly','FG','3977','Xúc xích tiệt trùng Heo cao bồi lắc phô mai 13gr','Xúc Xích Cao Bồi Xốt Lắc',48,8386.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:49.221','2026-11-25 20:09:29.304',NULL),(86,'02XX00312','Xúc xích tiệt trùng Heo cao bồi vị bắp 8hộp x 15cây x 32gr',2,'Thu','Hop','FG','4931','Xúc xích tiệt trùng Heo cao bồi đũa phép bắp 32gr','Xúc Xích Cao Bồi Đũa Phép',8,61500.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:08:49.347','2026-11-25 20:09:29.310',NULL),(87,'03CA00015','Tương cà CHIN-SU chai eo 3bl x 8chai x 250gr',4,'Thu','Cha','FG','0315','Ketchup Chinsu 250gr','Tương Cà Chinsu',24,15400.00,10.00,'/images/products/chinsu_chili.jpg','/images/products/chinsu_chili.jpg',1,'2026-11-25 20:08:49.377','2026-11-25 20:09:29.318',NULL),(88,'03GV00048','Muối tôm chua cay CHIN-SU 2bl x 6hũ x 120gr',4,'Thu','Hu','FG','4425','Spices & Herbs Chinsu muối tôm chua cay 120gr','Muối tôm Chinsu',12,14000.00,10.00,'/images/products/chinsu_chili.jpg','/images/products/chinsu_chili.jpg',1,'2026-11-25 20:08:49.406','2026-11-25 20:09:29.325',NULL),(89,'03HG00134','Hạt nêm CHIN-SU ngọt Tôm thơm thịt MN 6gói x 1.8kg',4,'Thu','Goi','FG','2157','Granules Chinsu ngọt tôm thơm thịt 1.8kg','Hạt nêm Chinsu',6,73600.00,10.00,'/images/products/chinsu_sauce.jpg','/images/products/chinsu_sauce.jpg',1,'2026-11-25 20:08:49.433','2026-11-25 20:09:29.332',NULL),(90,'03HG00156','Hạt nêm CHIN-SU ngọt Tôm thơm thịt MN (KG) KM 1chai nước chấm Đệ Nhị 900ml - 8gói x 900gr',4,'Thu','Goi','FG','1172','Granules Chinsu ngọt tôm thơm thịt 900gr','Hạt nêm Chinsu',8,45000.00,10.00,'/images/products/chinsu_sauce.jpg','/images/products/chinsu_sauce.jpg',1,'2026-11-25 20:08:49.491','2026-11-25 20:09:29.340',NULL),(91,'03HG00191','Hạt nêm CHIN-SU ngọt thanh x5 xương hầm cô đặc & rau củ MN KM 16chai tương ớt CHIN-SU MN 250gr - 16gói x 400gr',4,'Thu','Goi','FG','4248','Granules Chinsu ngọt thanh xương hầm cô đặc & rau củ 400gr','Hạt nêm Chinsu Ngọt Thanh',16,28000.00,10.00,'/images/products/chinsu_sauce.jpg','/images/products/chinsu_sauce.jpg',1,'2026-11-25 20:08:49.527','2026-11-25 20:09:29.347',NULL),(92,'03MR00009','Xốt mayonnaise CHIN-SU nguyên bản 24chai x 120gr',4,'Thu','Cha','FG','3580','Other sauces xốt mayonnaise Chinsu nguyên bản 120gr','Xốt mayonnaise Chinsu',24,18000.00,10.00,'/images/products/chinsu_chili.jpg','/images/products/chinsu_chili.jpg',1,'2026-11-25 20:08:49.551','2026-11-25 20:09:29.354',NULL),(93,'03MR00011','Xốt CHIN-SU Thịt nướng Mới gia vị hoàn chỉnh 8hộp x 10túi x 80gr',4,'Thu','Hop','FG','3949','Marinating Chinsu Gia vị hoàn chỉnh xốt thịt nướng 80gr','Xốt Chinsu',8,69000.00,10.00,'/images/products/chinsu_sauce.jpg','/images/products/chinsu_sauce.jpg',1,'2026-11-25 20:08:49.579','2026-11-25 20:09:29.361',NULL),(94,'03MR00024','Xốt nhà hàng CHIN-SU nướng phô mai 8hộp x 10túi x 80gr',4,'Thu','Hop','FG','4335','Marinating Chinsu Xốt nhà hàng nướng phô mai 80gr','Xốt nhà hàng Chinsu',8,85000.00,10.00,'/images/products/chinsu_sauce.jpg','/images/products/chinsu_sauce.jpg',1,'2026-11-25 20:08:49.602','2026-11-25 20:09:29.368',NULL),(95,'03MR00034','Xốt nhà hàng CHIN-SU lẩu Thái 8hộp x 10túi x 80gr',4,'Thu','Hop','FG','4694','Marinating Chinsu Xốt nhà hàng lẩu Thái 80gr','Xốt nhà hàng Chinsu',8,85000.00,10.00,'/images/products/chinsu_sauce.jpg','/images/products/chinsu_sauce.jpg',1,'2026-11-25 20:08:49.630','2026-11-25 20:09:29.375',NULL),(96,'03NM00521','NM Nam Ngư cao cấp MN KM 4bộ chén, dĩa  4hộp x 3chai x 500ml_Inactive',3,'Thu','Hop','FG','0321','Fish Sauces Nam Ngư cao cấp 500ml',NULL,4,114800.00,10.00,'/images/products/namngu_sauce.jpg','/images/products/namngu_sauce.jpg',1,'2026-11-25 20:08:49.652','2026-11-25 20:09:29.383',NULL),(97,'03NM00523','NC Nam Ngư Siêu tiết kiệm 4can x 4.8lít',3,'Thu','Can','FG','0235','Fish Sauces Nam Ngư Siêu tiết kiệm 4.8L','Nước mắm Nam Ngư siêu tiết kiệm Can',4,62800.00,10.00,'/images/products/namngu_sauce.jpg','/images/products/namngu_sauce.jpg',1,'2026-11-25 20:08:49.674','2026-11-25 20:09:29.390',NULL),(98,'03NM00601','Nước mắm Nam Ngư Nhãn Vàng 2bl x 6chai x 650ml',3,'Thu','Cha','FG','0880','Fish Sauces Nam Ngư Nhãn Vàng 650ml','Nước mắm Nam Ngư Nhãn Vàng',12,46000.00,10.00,'/images/products/namngu_sauce.jpg','/images/products/namngu_sauce.jpg',1,'2026-11-25 20:08:49.696','2026-11-25 20:09:29.397',NULL),(99,'03NM00684','Nước mắm CHIN-SU Cá Hồi đậm đặc 15chai x 500ml',3,'Thu','Cha','FG','0002','Fish Sauces Chinsu Cá Hồi đậm đặc 500ml','Nước mắm Chinsu Cá Hồi',15,46000.00,10.00,'/images/products/chinsu_sauce.jpg','/images/products/chinsu_sauce.jpg',1,'2026-11-25 20:08:49.721','2026-11-25 20:09:29.405',NULL),(100,'03NM00692','Nước mắm CHIN-SU cá cơm Biển Đông 12chai x 720ml',3,'Thu','Cha','FG','2271','Fish Sauces Chinsu Cá cơm Biển Đông 720ml','Nước mắm Chinsu Cá Cơm Biển Đông',12,56500.00,10.00,'/images/products/chinsu_sauce.jpg','/images/products/chinsu_sauce.jpg',1,'2026-11-25 20:08:49.770','2026-11-25 20:09:29.412',NULL),(101,'03NM00731','Nước mắm CHIN-SU cá cơm Biển Đông khẩu vị đang bán tại Nhật Bản 6chai x 500ml',3,'Thu','Cha','FG','3817','Fish Sauces Chinsu cá cơm Biển Đông cốt nhĩ 500ml','Nước mắm Chinsu Cá Cơm Biển Đông VIP',6,90300.00,10.00,'/images/products/chinsu_sauce.jpg','/images/products/chinsu_sauce.jpg',1,'2026-11-25 20:08:49.796','2026-11-25 20:09:29.419',NULL),(102,'03NM00734','Nước chấm Nam Ngư ớt tỏi Lý Sơn 12chai x 300ml',3,'Thu','Cha','FG','3939','Fish Sauces Nam Ngư ớt tỏi Lý Sơn 300ml','Nước chấm Nam Ngư pha sẵn',12,27500.00,10.00,'/images/products/chinsu_chili.jpg','/images/products/chinsu_chili.jpg',1,'2026-11-25 20:08:49.818','2026-11-25 20:09:29.428',NULL),(103,'03NM00786','Kho quẹt Nam Ngư 3bl x 4hũ x 200gr',3,'Thu','Hu','FG','4400','Fish sauces Nam Ngư kho quẹt 200gr','Kho quẹt Nam Ngư',12,27500.00,10.00,'/images/products/namngu_sauce.jpg','/images/products/namngu_sauce.jpg',1,'2026-11-25 20:08:49.842','2026-11-25 20:09:29.436',NULL),(104,'03NM00790','Nước chấm Nam Ngư Đệ Nhị (QR) 15chai x 900ml',3,'Thu','Cha','FG','0017','Fish Sauces Nam Ngư Đệ Nhị 900ml','Nước mắm Nam Ngư Đệ II',15,22200.00,10.00,'/images/products/namngu_sauce.jpg','/images/products/namngu_sauce.jpg',1,'2026-11-25 20:08:49.868','2026-11-25 20:09:29.443',NULL),(105,'03NM00816','Nước mắm Nam Ngư cao cấp 15chai x 500ml',3,'Thu','Cha','FG','0321','Fish Sauces Nam Ngư cao cấp 500ml','Nước mắm Nam Ngư Chai thủy tinh',15,51000.00,10.00,'/images/products/namngu_sauce.jpg','/images/products/namngu_sauce.jpg',1,'2026-11-25 20:08:50.005','2026-11-25 20:09:29.449',NULL),(106,'03NM00870','Nước mắm CHIN-SU 365 40N 6chai x 700ml',3,'Thu','Cha','FG','4657','Fish Sauces Chinsu 365 40N 700ml','Nước mắm Chinsu Cá Cơm Biển Đông 365',6,71500.00,10.00,'/images/products/namngu_sauce.jpg','/images/products/namngu_sauce.jpg',1,'2026-11-25 20:08:50.046','2026-11-25 20:09:29.456',NULL),(107,'03NM00881','Nước mắm Nam Ngư (QR) MN 3bl x 8chai x 500ml',3,'Thu','Cha','FG','0013','Fish Sauces Nam Ngư 500ml','Nước mắm Nam Ngư',24,31200.00,10.00,'/images/products/namngu_sauce.jpg','/images/products/namngu_sauce.jpg',1,'2026-11-25 20:08:50.081','2026-11-25 20:09:29.463',NULL),(108,'03NM00882','Nước mắm Nam Ngư (QR) MN 3bl x 6chai x 750ml',3,'Thu','Cha','FG','0014','Fish Sauces Nam Ngư 750ml','Nước mắm Nam Ngư',18,44500.00,10.00,'/images/products/namngu_sauce.jpg','/images/products/namngu_sauce.jpg',1,'2026-11-25 20:08:50.115','2026-11-25 20:09:29.470',NULL),(109,'03NM00883','Nước mắm Nam Ngư (QR) MN 15chai x 900ml',3,'Thu','Cha','FG','0208','Fish Sauces Nam Ngư 900ml','Nước mắm Nam Ngư',15,51800.00,10.00,'/images/products/namngu_sauce.jpg','/images/products/namngu_sauce.jpg',1,'2026-11-25 20:08:50.145','2026-11-25 20:09:29.477',NULL),(110,'03NM00912','Nước mắm Nam Ngư cá cơm chai thủy tinh MN 12chai x 500ml',3,'Thu','Cha','FG','4842','Fish Sauces Nam Ngư chai thủy tinh 500ml','Nước mắm Nam Ngư Chai thủy tinh',12,40000.00,10.00,'/images/products/namngu_sauce.jpg','/images/products/namngu_sauce.jpg',1,'2026-11-25 20:08:50.179','2026-11-25 20:09:29.483',NULL),(113,'02OM01001','Mì khoai tây Omachi Xốt Bò Hầm cao cấp 30gói x 80gr',1,'THÙNG','Gói','FG','OM_BOHAM_80G','Mì Omachi Xốt Bò Hầm','Mì Omachi Thượng Hạng',30,225000.00,10.00,'/images/products/omachi_bo_ham.jpg','/images/products/omachi_bo_ham.jpg',1,'2026-11-25 20:09:28.079','2026-11-25 20:09:29.492',NULL),(114,'02OM01002','Mì khoai tây Omachi Sườn Hầm Ngũ Quả 30gói x 80gr',1,'THÙNG','Gói','FG','OM_SUON_80G','Mì Omachi Sườn Hầm Ngũ Quả','Mì Omachi Thượng Hạng',30,225000.00,10.00,'/images/products/omachi_suon.jpg','/images/products/omachi_suon.jpg',1,'2026-11-25 20:09:28.098','2026-11-25 20:09:29.498',NULL),(115,'02OM01003','Mì trộn Omachi Xốt Spaghetti Bò Bằm 30gói x 90gr',1,'THÙNG','Gói','FG','OM_SPAGHETTI_90G','Mì Trộn Omachi Spaghetti','Mì Omachi Thượng Hạng',30,240000.00,10.00,'/images/products/omachi_spaghetti.jpg','/images/products/omachi_spaghetti.jpg',1,'2026-11-25 20:09:28.118','2026-11-25 20:09:29.505',NULL),(116,'02KK00501','Mì Kokomi 90 Tôm Chua Cay Siêu To Đậm Đà 30gói x 90gr',1,'THÙNG','Gói','FG','KK_TOM_90G','Mì Kokomi 90 Tôm Chua Cay','Mì Kokomi Đại Gia Đình',30,155000.00,10.00,'/images/products/kokomi_tom.jpg','/images/products/kokomi_tom.jpg',1,'2026-11-25 20:09:28.136','2026-11-25 20:09:29.511',NULL),(117,'02KK00502','Mì Kokomi Đại Vị Bò Hầm Rau Thơm 30gói x 90gr',1,'THÙNG','Gói','FG','KK_BO_90G','Mì Kokomi Đại Bò Hầm','Mì Kokomi Đại Gia Đình',30,155000.00,10.00,'/images/products/kokomi_tom.jpg','/images/products/kokomi_tom.jpg',1,'2026-11-25 20:09:28.156','2026-11-25 20:09:29.517',NULL),(118,'01PH00101','Phở Bò CHIN-SU Phố Cổ Hà Nội đậm vị truyền thống 30gói x 72gr',1,'THÙNG','Gói','FG','PH_BO_72G','Phở Bò CHIN-SU Phố Cổ','Phở Chinsu Thượng Hạng',30,270000.00,10.00,'/images/products/pho_bo.jpg','/images/products/pho_bo.jpg',1,'2026-11-25 20:09:28.175','2026-11-25 20:09:29.524',NULL),(119,'01PH00102','Phở Gà CHIN-SU Thượng Hạng Lá Chanh 30gói x 72gr',1,'THÙNG','Gói','FG','PH_GA_72G','Phở Gà CHIN-SU Lá Chanh','Phở Chinsu Thượng Hạng',30,270000.00,10.00,'/images/products/pho_bo.jpg','/images/products/pho_bo.jpg',1,'2026-11-25 20:09:28.198','2026-11-25 20:09:29.530',NULL),(120,'02XX00350','Xúc xích tiệt trùng Ponnie Thịt Heo Thơm Ngon 20gói x 5cây x 35gr',2,'THÙNG','Gói','FG','PN_HEO_5C_35G','Xúc xích Ponnie Thịt Heo','Xúc xích Ponnie Đậm Đà',20,360000.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:09:28.213','2026-11-25 20:09:29.536',NULL),(121,'02XX00351','Xúc xích tiệt trùng Ponnie Thịt Bò Hảo Hạng 20gói x 5cây x 35gr',2,'THÙNG','Gói','FG','PN_BO_5C_35G','Xúc xích Ponnie Thịt Bò','Xúc xích Ponnie Đậm Đà',20,375000.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:09:28.230','2026-11-25 20:09:29.542',NULL),(122,'02XX00360','Xúc xích Heo Cao Bồi Lắc Phô Mai Bắp Bơ 48ly x (3cây x 13gr + gia vị)',2,'THÙNG','Ly','FG','HCB_LAC_PHOMAI','Heo Cao Bồi Lắc Phô Mai','Ăn Vặt Heo Cao Bồi',48,480000.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:09:28.246','2026-11-25 20:09:29.548',NULL),(123,'02XX00370','Xúc xích tiệt trùng Ponnie Dinh Dưỡng Cao Cấp 16gói x 4cây x 70gr',2,'THÙNG','Gói','FG','PN_DINHDUONG_70G','Ponnie Dinh Dưỡng Cây Lớn','Xúc xích Ponnie Đậm Đà',16,384000.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:09:28.264','2026-11-25 20:09:29.555',NULL),(124,'02XX00380','Hotdog Ponnie Giòn Ăn Liền Lắc Muối Ớt Xanh 24gói x 35gr',2,'THÙNG','Gói','FG','PN_HOTDOG_GION','Hotdog Ponnie Giòn Muối Ớt','Ăn Vặt Tiện Lợi',24,288000.00,10.00,'/images/products/ponnie_sausage.jpg','/images/products/ponnie_sausage.jpg',1,'2026-11-25 20:09:28.282','2026-11-25 20:09:29.561',NULL),(125,'03NM00950','Nước mắm CHIN-SU Cá Cơm Than Đậm Đặc 12chai x 500ml',3,'THÙNG','Chai','FG','CS_CA_COM_500ML','Nước mắm CHIN-SU Cá Cơm Than','Nước Mắm Thượng Hạng',12,468000.00,10.00,'/images/products/chinsu_sauce.jpg','/images/products/chinsu_sauce.jpg',1,'2026-11-25 20:09:28.299','2026-11-25 20:09:29.568',NULL),(126,'03NM00960','Nước mắm Nam Ngư Đệ Nhị Thượng Hạng 15chai x 900ml',3,'THÙNG','Chai','FG','NN_DENHI_900ML','Nước mắm Nam Ngư Đệ Nhị','Nước Mắm Nam Ngư',15,360000.00,10.00,'/images/products/namngu_sauce.jpg','/images/products/namngu_sauce.jpg',1,'2026-11-25 20:09:28.316','2026-11-25 20:09:29.574',NULL),(127,'03NM00970','Nước chấm Nam Ngư Siêu Tiết Kiệm Can Lớn 6can x 2lít',3,'THÙNG','Can','FG','NN_TK_2L','Nam Ngư Tiết Kiệm Can 2L','Nước Mắm Nam Ngư',6,252000.00,10.00,'/images/products/namngu_sauce.jpg','/images/products/namngu_sauce.jpg',1,'2026-11-25 20:09:28.332','2026-11-25 20:09:29.580',NULL),(128,'03NM00980','Nước mắm Nam Ngư Ớt Tỏi Lý Sơn Chua Ngọt 12chai x 300ml',3,'THÙNG','Chai','FG','NN_OT_TOI_300ML','Nam Ngư Ớt Tỏi Lý Sơn','Nước Mắm Nam Ngư',12,276000.00,10.00,'/images/products/chinsu_chili.jpg','/images/products/chinsu_chili.jpg',1,'2026-11-25 20:09:28.350','2026-11-25 20:09:29.586',NULL),(129,'03NM00990','Nước mắm CHIN-SU Hương Cá Hồi Thượng Hạng 15chai x 500ml',3,'THÙNG','Chai','FG','CS_CA_HOI_500ML','Nước mắm CHIN-SU Cá Hồi','Nước Mắm Thượng Hạng',15,585000.00,10.00,'/images/products/chinsu_sauce.jpg','/images/products/chinsu_sauce.jpg',1,'2026-11-25 20:09:28.366','2026-11-25 20:09:29.591',NULL),(130,'03TO00010','Tương ớt CHIN-SU Cay Thượng Hạng Chai Đỏ 24chai x 250gr',4,'THÙNG','Chai','FG','CS_CHILI_250G','Tương ớt CHIN-SU Cay Thượng Hạng','Tương Ớt & Tương Cà CHIN-SU',24,288000.00,10.00,'/images/products/chinsu_chili.jpg','/images/products/chinsu_chili.jpg',1,'2026-11-25 20:09:28.382','2026-11-25 20:09:29.597',NULL),(131,'03TO00020','Tương ớt CHIN-SU Wasabi Vị Nhật Bản Độc Lạ 24chai x 250gr',4,'THÙNG','Chai','FG','CS_CHILI_WASABI','Tương ớt CHIN-SU Wasabi','Tương Ớt & Tương Cà CHIN-SU',24,360000.00,10.00,'/images/products/chinsu_chili.jpg','/images/products/chinsu_chili.jpg',1,'2026-11-25 20:09:28.398','2026-11-25 20:09:29.603',NULL),(132,'03TO00030','Tương ớt CHIN-SU Siêu Cay Vạn Người Mê 24chai x 250gr',4,'THÙNG','Chai','FG','CS_CHILI_SIEUCAY','Tương ớt CHIN-SU Siêu Cay','Tương Ớt & Tương Cà CHIN-SU',24,312000.00,10.00,'/images/products/chinsu_chili.jpg','/images/products/chinsu_chili.jpg',1,'2026-11-25 20:09:28.414','2026-11-25 20:09:29.608',NULL),(133,'03TO00040','Tương cà CHIN-SU Cà Chua Tươi Tự Nhiên 24chai x 250gr',4,'THÙNG','Chai','FG','CS_CATOMATO_250G','Tương cà CHIN-SU Cà Chua','Tương Ớt & Tương Cà CHIN-SU',24,288000.00,10.00,'/images/products/omachi_bo_ham.jpg','/images/products/omachi_bo_ham.jpg',1,'2026-11-25 20:09:28.431','2026-11-25 20:09:29.615',NULL),(134,'03TT00010','Nước tương Tam Thái Tử Nhất Ca Đậm Đặc 15chai x 500ml',4,'THÙNG','Chai','FG','TTT_NHAT_CA_500ML','Nước tương Tam Thái Tử Nhất Ca','Nước Tương Tam Thái Tử',15,255000.00,10.00,'/images/products/omachi_bo_ham.jpg','/images/products/omachi_bo_ham.jpg',1,'2026-11-25 20:09:28.447','2026-11-25 20:09:29.621',NULL),(135,'03TT00020','Nước tương Tam Thái Tử Nhị Ca Tiết Kiệm 15chai x 500ml',4,'THÙNG','Chai','FG','TTT_NHI_CA_500ML','Nước tương Tam Thái Tử Nhị Ca','Nước Tương Tam Thái Tử',15,195000.00,10.00,'/images/products/omachi_bo_ham.jpg','/images/products/omachi_bo_ham.jpg',1,'2026-11-25 20:09:28.464','2026-11-25 20:09:29.627',NULL),(136,'03HN00010','Hạt nêm CHIN-SU Ngọt Tôm Thơm Thịt 12gói x 800gr',4,'THÙNG','Gói','FG','CS_HATNEM_TOM_800G','Hạt nêm CHIN-SU Tôm Thịt','Gia Vị & Hạt Nêm CHIN-SU',12,420000.00,10.00,'/images/products/omachi_bo_ham.jpg','/images/products/omachi_bo_ham.jpg',1,'2026-11-25 20:09:28.483','2026-11-25 20:09:29.633',NULL),(137,'03HN00020','Hạt nêm CHIN-SU Thịt Heo Xương Hầm Cô Đặc 12gói x 900gr',4,'THÙNG','Gói','FG','CS_HATNEM_XUONG_900G','Hạt nêm CHIN-SU Xương Hầm','Gia Vị & Hạt Nêm CHIN-SU',12,444000.00,10.00,'/images/products/omachi_bo_ham.jpg','/images/products/omachi_bo_ham.jpg',1,'2026-11-25 20:09:28.499','2026-11-25 20:09:29.640',NULL),(138,'03MR00050','Xốt Ướp Nướng BBQ CHIN-SU Ngũ Vị Gia Vị Hoàn Chỉnh 24gói x 70gr',4,'THÙNG','Gói','FG','CS_XOT_BBQ_70G','Xốt BBQ CHIN-SU','Xốt Gia Vị Hoàn Chỉnh',24,264000.00,10.00,'/images/products/chinsu_sauce.jpg','/images/products/chinsu_sauce.jpg',1,'2026-11-25 20:09:28.515','2026-11-25 20:09:29.648',NULL),(139,'00CF00095','Cà phê hòa tan Vinacafé CHẤT 3in1 Sài Gòn Đậm Vị 24bịch x 290gr',5,'THÙNG','Bịch','FG','VCF_CHAT_290G','Vinacafé CHẤT Sài Gòn','Cà Phê Hòa Tan Vinacafé',24,552000.00,10.00,'/images/products/coffee.jpg','/images/products/coffee.jpg',1,'2026-11-25 20:09:28.531','2026-11-25 20:09:29.655',NULL),(140,'00CF00102','Nước tăng lực vị cà phê Wake-up 247 chai 24chai x 330ml',5,'THÙNG','Chai','FG','WU_247_CHAI_330ML','Wake-up 247 Chai','Nước Tăng Lực Wake-up 247',24,216000.00,10.00,'/images/products/coffee.jpg','/images/products/coffee.jpg',1,'2026-11-25 20:09:28.547','2026-11-25 20:09:29.661',NULL),(141,'00CF00105','Nước tăng lực vị cà phê Wake-up 247 lon tiện lợi 24lon x 245ml',5,'THÙNG','Lon','FG','WU_247_LON_245ML','Wake-up 247 Lon','Nước Tăng Lực Wake-up 247',24,228000.00,10.00,'/images/products/coffee.jpg','/images/products/coffee.jpg',1,'2026-11-25 20:09:28.562','2026-11-25 20:09:29.667',NULL),(142,'00CF00120','Cà phê sữa hòa tan Wake-up Café Sữa Đá 20hộp x 10gói x 20gr',5,'THÙNG','Hộp','FG','WU_SUA_DA_200G','Wake-up Café Sữa Đá','Cà Phê Wake-up',20,480000.00,10.00,'/images/products/coffee.jpg','/images/products/coffee.jpg',1,'2026-11-25 20:09:28.580','2026-11-25 20:09:29.673',NULL),(143,'00CF00135','Cà phê sữa Vinacafé Biên Hòa Gold 3in1 Hảo Hạng 24bịch x 20gói x 20gr',5,'THÙNG','Bịch','FG','VCF_GOLD_400G','Vinacafé Gold 3in1','Cà Phê Hòa Tan Vinacafé',24,624000.00,10.00,'/images/products/coffee.jpg','/images/products/coffee.jpg',1,'2026-11-25 20:09:28.598','2026-11-25 20:09:29.679',NULL),(144,'00TU00010','Nước khoáng thiên nhiên Vĩnh Hảo có ga bổ sung khoáng 24chai x 500ml',5,'THÙNG','Chai','FG','VH_GA_500ML','Nước khoáng có ga Vĩnh Hảo','Nước Khoáng Vĩnh Hảo',24,192000.00,10.00,'/images/products/omachi_bo_ham.jpg','/images/products/omachi_bo_ham.jpg',1,'2026-11-25 20:09:28.615','2026-11-25 20:09:29.685',NULL),(145,'00TU00020','Nước khoáng thiên nhiên không ga cao cấp Vivant 24chai x 500ml',5,'THÙNG','Chai','FG','VIVANT_500ML','Nước khoáng Vivant','Nước Khoáng Vĩnh Hảo',24,180000.00,10.00,'/images/products/omachi_bo_ham.jpg','/images/products/omachi_bo_ham.jpg',1,'2026-11-25 20:09:28.632','2026-11-25 20:09:29.690',NULL);
/*!40000 ALTER TABLE `products` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promotion_buy_n_get_m`
--

DROP TABLE IF EXISTS `promotion_buy_n_get_m`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promotion_buy_n_get_m` (
  `promotion_id` bigint NOT NULL,
  `buy_quantity` int NOT NULL,
  `free_quantity` int NOT NULL,
  PRIMARY KEY (`promotion_id`),
  CONSTRAINT `promotion_buy_n_get_m_promotion_id_fkey` FOREIGN KEY (`promotion_id`) REFERENCES `promotions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotion_buy_n_get_m`
--

LOCK TABLES `promotion_buy_n_get_m` WRITE;
/*!40000 ALTER TABLE `promotion_buy_n_get_m` DISABLE KEYS */;
INSERT INTO `promotion_buy_n_get_m` VALUES (9,5,1);
/*!40000 ALTER TABLE `promotion_buy_n_get_m` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promotion_buy_n_get_m_items`
--

DROP TABLE IF EXISTS `promotion_buy_n_get_m_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promotion_buy_n_get_m_items` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `promotion_id` bigint NOT NULL,
  `buy_product_id` bigint NOT NULL,
  `free_product_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `promotion_buy_n_get_m_items_promotion_id_fkey` (`promotion_id`),
  KEY `promotion_buy_n_get_m_items_buy_product_id_fkey` (`buy_product_id`),
  KEY `promotion_buy_n_get_m_items_free_product_id_fkey` (`free_product_id`),
  CONSTRAINT `promotion_buy_n_get_m_items_buy_product_id_fkey` FOREIGN KEY (`buy_product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `promotion_buy_n_get_m_items_free_product_id_fkey` FOREIGN KEY (`free_product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `promotion_buy_n_get_m_items_promotion_id_fkey` FOREIGN KEY (`promotion_id`) REFERENCES `promotion_buy_n_get_m` (`promotion_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotion_buy_n_get_m_items`
--

LOCK TABLES `promotion_buy_n_get_m_items` WRITE;
/*!40000 ALTER TABLE `promotion_buy_n_get_m_items` DISABLE KEYS */;
INSERT INTO `promotion_buy_n_get_m_items` VALUES (3,9,116,145);
/*!40000 ALTER TABLE `promotion_buy_n_get_m_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promotion_claim_items`
--

DROP TABLE IF EXISTS `promotion_claim_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promotion_claim_items` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `claim_id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  `free_quantity` decimal(14,2) NOT NULL,
  `used_quantity` decimal(14,2) NOT NULL DEFAULT '0.00',
  PRIMARY KEY (`id`),
  UNIQUE KEY `promotion_claim_items_claim_id_product_id_key` (`claim_id`,`product_id`),
  KEY `promotion_claim_items_product_id_fkey` (`product_id`),
  CONSTRAINT `promotion_claim_items_claim_id_fkey` FOREIGN KEY (`claim_id`) REFERENCES `promotion_claims` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `promotion_claim_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotion_claim_items`
--

LOCK TABLES `promotion_claim_items` WRITE;
/*!40000 ALTER TABLE `promotion_claim_items` DISABLE KEYS */;
INSERT INTO `promotion_claim_items` VALUES (3,3,3,1.00,1.00),(4,4,3,2.00,2.00),(5,5,3,1.00,0.00);
/*!40000 ALTER TABLE `promotion_claim_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promotion_claim_orders`
--

DROP TABLE IF EXISTS `promotion_claim_orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promotion_claim_orders` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `claim_id` bigint NOT NULL,
  `sales_order_id` bigint NOT NULL,
  `cash_amount` decimal(14,2) NOT NULL DEFAULT '0.00',
  PRIMARY KEY (`id`),
  UNIQUE KEY `promotion_claim_orders_sales_order_id_key` (`sales_order_id`),
  KEY `promotion_claim_orders_claim_id_fkey` (`claim_id`),
  CONSTRAINT `promotion_claim_orders_claim_id_fkey` FOREIGN KEY (`claim_id`) REFERENCES `promotion_claims` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `promotion_claim_orders_sales_order_id_fkey` FOREIGN KEY (`sales_order_id`) REFERENCES `sales_orders` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotion_claim_orders`
--

LOCK TABLES `promotion_claim_orders` WRITE;
/*!40000 ALTER TABLE `promotion_claim_orders` DISABLE KEYS */;
INSERT INTO `promotion_claim_orders` VALUES (3,3,13,280000.00),(4,4,14,225000.00),(5,4,15,160000.00),(6,5,18,360000.00);
/*!40000 ALTER TABLE `promotion_claim_orders` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promotion_claim_po_deductions`
--

DROP TABLE IF EXISTS `promotion_claim_po_deductions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promotion_claim_po_deductions` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `claim_id` bigint NOT NULL,
  `purchase_order_id` bigint NOT NULL,
  `cash_deducted` decimal(14,2) NOT NULL DEFAULT '0.00',
  `free_goods_value_deducted` decimal(14,2) NOT NULL DEFAULT '0.00',
  `free_items_json` text COLLATE utf8mb4_unicode_ci,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `promotion_claim_po_deductions_claim_id_fkey` (`claim_id`),
  KEY `promotion_claim_po_deductions_purchase_order_id_fkey` (`purchase_order_id`),
  CONSTRAINT `promotion_claim_po_deductions_claim_id_fkey` FOREIGN KEY (`claim_id`) REFERENCES `promotion_claims` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `promotion_claim_po_deductions_purchase_order_id_fkey` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotion_claim_po_deductions`
--

LOCK TABLES `promotion_claim_po_deductions` WRITE;
/*!40000 ALTER TABLE `promotion_claim_po_deductions` DISABLE KEYS */;
INSERT INTO `promotion_claim_po_deductions` VALUES (3,3,7,280000.00,212000.00,'[{\"productId\":\"3\",\"sku\":\"01PH00075\",\"productName\":\"Phở Bò CHIN-SU Story 30gói x 80gr\",\"qty\":1,\"unitPrice\":212000,\"value\":212000}]','2026-11-29 14:49:24.697'),(4,4,9,385000.00,424000.00,'[{\"productId\":\"3\",\"sku\":\"01PH00075\",\"productName\":\"Phở Bò CHIN-SU Story 30gói x 80gr\",\"qty\":2,\"unitPrice\":212000,\"value\":424000}]','2026-12-03 05:07:36.051');
/*!40000 ALTER TABLE `promotion_claim_po_deductions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promotion_claims`
--

DROP TABLE IF EXISTS `promotion_claims`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promotion_claims` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `claim_code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `distributor_id` bigint NOT NULL,
  `claim_month` varchar(7) COLLATE utf8mb4_unicode_ci NOT NULL,
  `total_orders_count` int NOT NULL DEFAULT '0',
  `total_cash_amount` decimal(14,2) NOT NULL DEFAULT '0.00',
  `used_cash_amount` decimal(14,2) NOT NULL DEFAULT '0.00',
  `status` enum('PENDING_APPROVAL','APPROVED','PARTIALLY_APPLIED','SETTLED','REJECTED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING_APPROVAL',
  `is_window_override` tinyint(1) NOT NULL DEFAULT '0',
  `notes` text COLLATE utf8mb4_unicode_ci,
  `rejection_reason` text COLLATE utf8mb4_unicode_ci,
  `created_by` bigint DEFAULT NULL,
  `approved_by` bigint DEFAULT NULL,
  `approved_at` datetime(3) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `promotion_claims_claim_code_key` (`claim_code`),
  KEY `promotion_claims_distributor_id_claim_month_idx` (`distributor_id`,`claim_month`),
  KEY `promotion_claims_status_idx` (`status`),
  KEY `promotion_claims_created_by_fkey` (`created_by`),
  KEY `promotion_claims_approved_by_fkey` (`approved_by`),
  CONSTRAINT `promotion_claims_approved_by_fkey` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `promotion_claims_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `promotion_claims_distributor_id_fkey` FOREIGN KEY (`distributor_id`) REFERENCES `distributors` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotion_claims`
--

LOCK TABLES `promotion_claims` WRITE;
/*!40000 ALTER TABLE `promotion_claims` DISABLE KEYS */;
INSERT INTO `promotion_claims` VALUES (3,'THKM-202609-9001',1,'2026-09',1,280000.00,280000.00,'SETTLED',0,'Thu hồi KM tháng 09/2026 (đã cấn trừ hết vào PO-202610-9001)',NULL,7,1,'2026-10-04 09:00:00.000','2026-11-29 14:49:24.647','2026-11-29 14:49:24.647'),(4,'THKM-202610-9002',1,'2026-10',2,385000.00,385000.00,'SETTLED',0,'Thu hồi KM tháng 10/2026 NPP Test — Sẵn sàng bù trừ khi lập PO',NULL,7,1,'2026-11-05 10:15:00.000','2026-11-29 14:49:24.660','2026-12-03 05:07:36.047'),(5,'THKM-202610-9003',2,'2026-10',1,360000.00,0.00,'PENDING_APPROVAL',0,'NPP Miền Bắc gửi thu hồi KM tháng 10/2026 chờ Admin duyệt',NULL,18,NULL,NULL,'2026-11-29 14:49:24.670','2026-11-29 14:49:24.670');
/*!40000 ALTER TABLE `promotion_claims` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promotion_combo_items`
--

DROP TABLE IF EXISTS `promotion_combo_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promotion_combo_items` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `promotion_id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  `quantity` decimal(14,2) NOT NULL DEFAULT '1.00',
  PRIMARY KEY (`id`),
  KEY `promotion_combo_items_promotion_id_fkey` (`promotion_id`),
  KEY `promotion_combo_items_product_id_fkey` (`product_id`),
  CONSTRAINT `promotion_combo_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `promotion_combo_items_promotion_id_fkey` FOREIGN KEY (`promotion_id`) REFERENCES `promotion_combos` (`promotion_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotion_combo_items`
--

LOCK TABLES `promotion_combo_items` WRITE;
/*!40000 ALTER TABLE `promotion_combo_items` DISABLE KEYS */;
INSERT INTO `promotion_combo_items` VALUES (5,11,113,1.00),(6,11,140,1.00);
/*!40000 ALTER TABLE `promotion_combo_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promotion_combos`
--

DROP TABLE IF EXISTS `promotion_combos`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promotion_combos` (
  `promotion_id` bigint NOT NULL,
  `combo_price` decimal(14,2) NOT NULL,
  PRIMARY KEY (`promotion_id`),
  CONSTRAINT `promotion_combos_promotion_id_fkey` FOREIGN KEY (`promotion_id`) REFERENCES `promotions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotion_combos`
--

LOCK TABLES `promotion_combos` WRITE;
/*!40000 ALTER TABLE `promotion_combos` DISABLE KEYS */;
INSERT INTO `promotion_combos` VALUES (11,390000.00);
/*!40000 ALTER TABLE `promotion_combos` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promotion_invoice_discounts`
--

DROP TABLE IF EXISTS `promotion_invoice_discounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promotion_invoice_discounts` (
  `promotion_id` bigint NOT NULL,
  `min_order_amount` decimal(14,2) NOT NULL,
  `discount_percent` decimal(5,2) DEFAULT NULL,
  `discount_amount` decimal(14,2) DEFAULT NULL,
  PRIMARY KEY (`promotion_id`),
  CONSTRAINT `promotion_invoice_discounts_promotion_id_fkey` FOREIGN KEY (`promotion_id`) REFERENCES `promotions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotion_invoice_discounts`
--

LOCK TABLES `promotion_invoice_discounts` WRITE;
/*!40000 ALTER TABLE `promotion_invoice_discounts` DISABLE KEYS */;
INSERT INTO `promotion_invoice_discounts` VALUES (12,2000000.00,3.00,NULL),(13,5000000.00,6.00,NULL);
/*!40000 ALTER TABLE `promotion_invoice_discounts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promotion_percentage_discounts`
--

DROP TABLE IF EXISTS `promotion_percentage_discounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promotion_percentage_discounts` (
  `promotion_id` bigint NOT NULL,
  `discount_percent` decimal(5,2) NOT NULL,
  `min_quantity` decimal(14,2) DEFAULT '1.00',
  `max_quantity_per_order` decimal(14,2) DEFAULT NULL,
  PRIMARY KEY (`promotion_id`),
  CONSTRAINT `promotion_percentage_discounts_promotion_id_fkey` FOREIGN KEY (`promotion_id`) REFERENCES `promotions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotion_percentage_discounts`
--

LOCK TABLES `promotion_percentage_discounts` WRITE;
/*!40000 ALTER TABLE `promotion_percentage_discounts` DISABLE KEYS */;
INSERT INTO `promotion_percentage_discounts` VALUES (10,8.00,3.00,50.00);
/*!40000 ALTER TABLE `promotion_percentage_discounts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promotion_percentage_products`
--

DROP TABLE IF EXISTS `promotion_percentage_products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promotion_percentage_products` (
  `promotion_id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  PRIMARY KEY (`promotion_id`,`product_id`),
  KEY `promotion_percentage_products_product_id_fkey` (`product_id`),
  CONSTRAINT `promotion_percentage_products_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `promotion_percentage_products_promotion_id_fkey` FOREIGN KEY (`promotion_id`) REFERENCES `promotion_percentage_discounts` (`promotion_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotion_percentage_products`
--

LOCK TABLES `promotion_percentage_products` WRITE;
/*!40000 ALTER TABLE `promotion_percentage_products` DISABLE KEYS */;
INSERT INTO `promotion_percentage_products` VALUES (10,113),(10,130);
/*!40000 ALTER TABLE `promotion_percentage_products` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promotions`
--

DROP TABLE IF EXISTS `promotions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promotions` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `distributor_id` bigint DEFAULT NULL,
  `promotion_type` enum('PERCENTAGE','COMBO','BUY_N_GET_M','INVOICE_DISCOUNT') COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL,
  `status` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL,
  `circular_code` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `circular_sent_at` datetime(3) DEFAULT NULL,
  `issued_by` bigint DEFAULT NULL,
  `scope` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ALL',
  PRIMARY KEY (`id`),
  UNIQUE KEY `promotions_circular_code_key` (`circular_code`),
  KEY `promotions_distributor_id_status_idx` (`distributor_id`,`status`),
  KEY `promotions_issued_by_fkey` (`issued_by`),
  CONSTRAINT `promotions_distributor_id_fkey` FOREIGN KEY (`distributor_id`) REFERENCES `distributors` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `promotions_issued_by_fkey` FOREIGN KEY (`issued_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=18 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotions`
--

LOCK TABLES `promotions` WRITE;
/*!40000 ALTER TABLE `promotions` DISABLE KEYS */;
INSERT INTO `promotions` VALUES (9,1,'BUY_N_GET_M','Mua 5 Mì Kokomi tặng 1 Nước khoáng Vivant','Tặng kèm 1 thùng Nước khoáng Vivant 500ml (0đ) khi mua đủ 5 thùng Mì Kokomi 90 Tôm Chua Cay.','2026-11-26','2027-01-25',1,'2026-11-26 13:13:38.219','2026-11-29 14:49:02.557','CV-KM-202611-0009','2026-11-26 13:13:38.219',1,'ALL'),(10,1,'PERCENTAGE','Nhập sỉ Omachi & CHIN-SU giảm 8% (từ 3 thùng)','Giảm ngay 8% đơn giá khi đặt từ 3 thùng trở lên (áp dụng tối đa 50 thùng/đơn).','2026-11-26','2027-01-25',1,'2026-11-26 13:13:38.241','2026-11-29 14:49:02.573','CV-KM-202611-0010','2026-11-26 13:13:38.241',1,'ALL'),(11,1,'COMBO','Combo Điểm Bán: Omachi Bò Hầm + Wake-up 247','Mua trọn bộ 1 thùng Omachi Xốt Bò Hầm + 1 thùng Wake-up 247 chai với giá ưu đãi chỉ 390.000đ.','2026-11-26','2027-01-25',1,'2026-11-26 13:13:38.259','2026-11-29 14:49:02.585','CV-KM-202611-0011','2026-11-26 13:13:38.259',1,'ALL'),(12,1,'INVOICE_DISCOUNT','Chiết khấu Bậc 1 — Đơn từ 2 triệu giảm 3%','Áp dụng cho đơn hàng đạt giá trị thanh toán từ 2.000.000đ trở lên.','2026-11-26','2027-01-25',1,'2026-11-26 13:13:38.274','2026-11-29 14:49:02.597','CV-KM-202611-0012','2026-11-26 13:13:38.274',1,'ALL'),(13,1,'INVOICE_DISCOUNT','Chiết khấu Bậc 2 (VIP) — Đơn từ 5 triệu giảm 6%','Ưu đãi bậc cao cho đơn hàng lớn đạt từ 5.000.000đ trở lên.','2026-11-26','2027-01-25',1,'2026-11-26 13:13:38.288','2026-11-29 14:49:02.606','CV-KM-202611-0013','2026-11-26 13:13:38.288',1,'ALL');
/*!40000 ALTER TABLE `promotions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purchase_order_items`
--

DROP TABLE IF EXISTS `purchase_order_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_order_items` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `purchase_order_id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  `quantity` decimal(14,2) NOT NULL,
  `quantity_received` decimal(14,2) NOT NULL DEFAULT '0.00',
  `unit_price` decimal(14,2) NOT NULL,
  `promo_compensated_qty` decimal(14,2) NOT NULL DEFAULT '0.00',
  PRIMARY KEY (`id`),
  UNIQUE KEY `purchase_order_items_purchase_order_id_product_id_key` (`purchase_order_id`,`product_id`),
  KEY `purchase_order_items_product_id_fkey` (`product_id`),
  CONSTRAINT `purchase_order_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `purchase_order_items_purchase_order_id_fkey` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=110 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_order_items`
--

LOCK TABLES `purchase_order_items` WRITE;
/*!40000 ALTER TABLE `purchase_order_items` DISABLE KEYS */;
INSERT INTO `purchase_order_items` VALUES (1,1,68,100.00,100.00,95000.00,0.00),(2,1,139,100.00,100.00,552000.00,0.00),(6,4,1,30.00,30.00,265000.00,0.00),(7,4,3,30.00,30.00,8000.00,0.00),(8,4,4,30.00,30.00,2733.33,0.00),(9,4,6,30.00,30.00,2340.00,0.00),(10,4,7,30.00,30.00,5833.33,0.00),(11,4,8,30.00,30.00,3833.33,0.00),(12,4,10,30.00,30.00,3833.33,0.00),(13,4,12,30.00,30.00,3833.33,0.00),(14,4,13,30.00,30.00,3833.33,0.00),(15,4,14,30.00,30.00,2000.00,0.00),(16,4,15,30.00,30.00,5833.33,0.00),(17,4,16,30.00,30.00,5833.33,0.00),(18,4,17,30.00,30.00,2586.67,0.00),(19,4,18,30.00,30.00,3600.00,0.00),(20,4,19,30.00,30.00,3600.00,0.00),(21,4,20,30.00,30.00,2484.85,0.00),(22,4,23,30.00,30.00,7500.00,0.00),(23,4,24,30.00,30.00,13000.00,0.00),(24,4,25,30.00,30.00,8000.00,0.00),(25,4,26,30.00,30.00,7500.00,0.00),(26,4,27,30.00,30.00,7500.00,0.00),(27,4,28,30.00,30.00,7500.00,0.00),(28,4,29,30.00,30.00,7500.00,0.00),(29,4,30,30.00,30.00,12000.00,0.00),(30,4,31,30.00,30.00,12000.00,0.00),(31,4,32,30.00,30.00,12000.00,0.00),(32,4,33,30.00,30.00,10700.00,0.00),(33,4,34,30.00,30.00,7500.00,0.00),(34,4,35,30.00,30.00,13000.00,0.00),(35,4,36,30.00,30.00,10708.33,0.00),(36,4,43,30.00,30.00,9500.00,0.00),(37,4,44,30.00,30.00,9500.00,0.00),(38,4,45,30.00,30.00,9500.00,0.00),(39,4,46,30.00,30.00,15000.00,0.00),(40,4,47,30.00,30.00,15000.00,0.00),(41,4,48,30.00,30.00,15000.00,0.00),(42,4,52,30.00,30.00,24000.00,0.00),(43,4,53,30.00,30.00,24000.00,0.00),(44,4,54,30.00,30.00,24000.00,0.00),(45,4,55,30.00,30.00,24000.00,0.00),(46,4,56,30.00,30.00,24000.00,0.00),(47,4,58,30.00,30.00,13000.00,0.00),(48,4,59,30.00,30.00,10666.67,0.00),(49,4,60,30.00,30.00,10666.67,0.00),(50,4,61,30.00,30.00,16400.00,0.00),(51,4,62,30.00,30.00,16400.00,0.00),(52,4,63,30.00,30.00,28000.00,0.00),(53,4,64,30.00,30.00,8000.00,0.00),(54,4,65,30.00,30.00,95000.00,0.00),(55,4,66,30.00,30.00,95000.00,0.00),(56,4,67,30.00,30.00,12700.00,0.00),(57,4,69,30.00,30.00,61500.00,0.00),(58,4,70,30.00,30.00,61500.00,0.00),(59,4,71,30.00,30.00,75600.00,0.00),(60,4,72,30.00,30.00,8386.00,0.00),(61,4,73,30.00,30.00,8386.00,0.00),(62,4,74,30.00,30.00,8386.00,0.00),(63,4,75,30.00,30.00,8386.00,0.00),(64,4,76,30.00,30.00,14000.00,0.00),(65,4,77,30.00,30.00,75600.00,0.00),(66,4,78,30.00,30.00,12700.00,0.00),(67,4,79,30.00,30.00,8000.00,0.00),(68,4,80,30.00,30.00,8000.00,0.00),(69,4,81,30.00,30.00,96000.00,0.00),(70,4,82,30.00,30.00,70000.00,0.00),(71,4,83,30.00,30.00,12600.00,0.00),(72,4,84,30.00,30.00,12600.00,0.00),(73,4,85,30.00,30.00,8386.00,0.00),(74,4,86,30.00,30.00,61500.00,0.00),(75,4,87,30.00,30.00,15400.00,0.00),(76,4,88,30.00,30.00,14000.00,0.00),(77,4,89,30.00,30.00,73600.00,0.00),(78,4,90,30.00,30.00,45000.00,0.00),(79,4,91,30.00,30.00,28000.00,0.00),(80,4,92,30.00,30.00,18000.00,0.00),(81,4,93,30.00,30.00,69000.00,0.00),(82,4,94,30.00,30.00,85000.00,0.00),(83,4,95,30.00,30.00,85000.00,0.00),(84,4,96,30.00,30.00,114800.00,0.00),(85,4,97,30.00,30.00,62800.00,0.00),(86,4,98,30.00,30.00,46000.00,0.00),(87,4,99,30.00,30.00,46000.00,0.00),(88,4,100,30.00,30.00,56500.00,0.00),(89,4,101,30.00,30.00,90300.00,0.00),(90,4,102,30.00,30.00,27500.00,0.00),(91,4,103,30.00,30.00,27500.00,0.00),(92,4,104,30.00,30.00,22200.00,0.00),(93,4,105,30.00,30.00,51000.00,0.00),(94,4,106,30.00,30.00,71500.00,0.00),(95,4,107,30.00,30.00,31200.00,0.00),(96,4,108,30.00,30.00,44500.00,0.00),(97,4,109,30.00,30.00,51800.00,0.00),(98,4,110,30.00,30.00,40000.00,0.00),(101,7,3,30.00,30.00,212000.00,1.00),(102,7,4,200.00,200.00,6400.00,0.00),(103,8,3,25.00,0.00,212000.00,0.00),(104,8,4,300.00,0.00,6400.00,0.00),(105,9,3,20.00,0.00,212000.00,2.00),(106,9,6,400.00,0.00,2180.00,0.00),(107,10,3,35.00,0.00,212000.00,0.00),(108,10,6,400.00,0.00,2180.00,0.00),(109,11,3,120.00,0.00,212000.00,0.00);
/*!40000 ALTER TABLE `purchase_order_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purchase_order_status_history`
--

DROP TABLE IF EXISTS `purchase_order_status_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_order_status_history` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `purchase_order_id` bigint NOT NULL,
  `from_status` enum('DRAFT','PENDING_APPROVAL','WAITING_RECEIVE','PARTIALLY_RECEIVED','COMPLETED','REJECTED','CANCELLED') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `to_status` enum('DRAFT','PENDING_APPROVAL','WAITING_RECEIVE','PARTIALLY_RECEIVED','COMPLETED','REJECTED','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL,
  `changed_by_id` bigint DEFAULT NULL,
  `changed_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `notes` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  KEY `purchase_order_status_history_purchase_order_id_fkey` (`purchase_order_id`),
  KEY `purchase_order_status_history_changed_by_id_fkey` (`changed_by_id`),
  CONSTRAINT `purchase_order_status_history_changed_by_id_fkey` FOREIGN KEY (`changed_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `purchase_order_status_history_purchase_order_id_fkey` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=30 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_order_status_history`
--

LOCK TABLES `purchase_order_status_history` WRITE;
/*!40000 ALTER TABLE `purchase_order_status_history` DISABLE KEYS */;
INSERT INTO `purchase_order_status_history` VALUES (1,1,NULL,'DRAFT',NULL,'2026-11-25 20:39:34.420','Khởi tạo đơn đặt hàng mua (Nháp)'),(2,1,'DRAFT','WAITING_RECEIVE',NULL,'2026-11-25 20:39:34.450','Gửi đơn hàng trực tiếp từ màn hình lập PO'),(3,1,'WAITING_RECEIVE','COMPLETED',NULL,'2026-11-25 20:39:55.028','Nhận hàng nhập kho: 02XX00200: nhận 100 (Lô: LOT-02XX00200-20261125), 00CF00095: nhận 100 (Lô: LOT-00CF00095-20261125)'),(10,4,NULL,'WAITING_RECEIVE',NULL,'2026-11-26 13:54:41.348','Tạo và gửi đơn đặt hàng cho NCC (Chuyến nhập kho TRIP-IN-20261126-3695)'),(11,4,'WAITING_RECEIVE','COMPLETED',NULL,'2026-11-26 13:55:28.843','Nhập kho từ chuyến xe TRIP-IN-20261126-3695: 00CF00080: nhận 30 (Lô LOT-00CF00080-20261126, Vị trí KHO-A1), 01PH00075: nhận 30 (Lô LOT-01PH00075-20261126, Vị trí KHO-A1), 02KK00313: nhận 30 (Lô LOT-02KK00313-20261126, Vị trí KHO-A1), 02KK00314: nhận 30 (Lô LOT-02KK00314-20261126, Vị trí KHO-A1), 02KK00321: nhận 30 (Lô LOT-02KK00321-20261126, Vị trí KHO-A1), 02KK00360: nhận 30 (Lô LOT-02KK00360-20261126, Vị trí KHO-A1), 02KK00420: nhận 30 (Lô LOT-02KK00420-20261126, Vị trí KHO-A1), 02KK00439: nhận 30 (Lô LOT-02KK00439-20261126, Vị trí KHO-A1), 02KK00440: nhận 30 (Lô LOT-02KK00440-20261126, Vị trí KHO-A1), 02KK00460: nhận 30 (Lô LOT-02KK00460-20261126, Vị trí KHO-A1), 02KK00463: nhận 30 (Lô LOT-02KK00463-20261126, Vị trí KHO-A1), 02KK00465: nhận 30 (Lô LOT-02KK00465-20261126, Vị trí KHO-A1), 02KK00476: nhận 30 (Lô LOT-02KK00476-20261126, Vị trí KHO-A1), 02KK00481: nhận 30 (Lô LOT-02KK00481-20261126, Vị trí KHO-A1), 02KK00483: nhận 30 (Lô LOT-02KK00483-20261126, Vị trí KHO-A1), 02KK00485: nhận 30 (Lô LOT-02KK00485-20261126, Vị trí KHO-A1), 02OM00338: nhận 30 (Lô LOT-02OM00338-20261126, Vị trí KHO-A1), 02OM00447: nhận 30 (Lô LOT-02OM00447-20261126, Vị trí KHO-A1), 02OM00618: nhận 30 (Lô LOT-02OM00618-20261126, Vị trí KHO-A1), 02OM00770: nhận 30 (Lô LOT-02OM00770-20261126, Vị trí KHO-A1), 02OM00770Z: nhận 30 (Lô LOT-02OM00770Z-20261126, Vị trí KHO-A1), 02OM00771: nhận 30 (Lô LOT-02OM00771-20261126, Vị trí KHO-A1), 02OM00772: nhận 30 (Lô LOT-02OM00772-20261126, Vị trí KHO-A1), 02OM00773: nhận 30 (Lô LOT-02OM00773-20261126, Vị trí KHO-A1), 02OM00774: nhận 30 (Lô LOT-02OM00774-20261126, Vị trí KHO-A1), 02OM00775: nhận 30 (Lô LOT-02OM00775-20261126, Vị trí KHO-A1), 02OM00778: nhận 30 (Lô LOT-02OM00778-20261126, Vị trí KHO-A1), 02OM00781: nhận 30 (Lô LOT-02OM00781-20261126, Vị trí KHO-A1), 02OM00785: nhận 30 (Lô LOT-02OM00785-20261126, Vị trí KHO-A1), 02OM00809: nhận 30 (Lô LOT-02OM00809-20261126, Vị trí KHO-A1), 02OM00857: nhận 30 (Lô LOT-02OM00857-20261126, Vị trí KHO-A1), 02OM00858: nhận 30 (Lô LOT-02OM00858-20261126, Vị trí KHO-A1), 02OM00859: nhận 30 (Lô LOT-02OM00859-20261126, Vị trí KHO-A1), 02OM00860: nhận 30 (Lô LOT-02OM00860-20261126, Vị trí KHO-A1), 02OM00861: nhận 30 (Lô LOT-02OM00861-20261126, Vị trí KHO-A1), 02OM00862: nhận 30 (Lô LOT-02OM00862-20261126, Vị trí KHO-A1), 02OM00897: nhận 30 (Lô LOT-02OM00897-20261126, Vị trí KHO-A1), 02OM00898: nhận 30 (Lô LOT-02OM00898-20261126, Vị trí KHO-A1), 02OM00899: nhận 30 (Lô LOT-02OM00899-20261126, Vị trí KHO-A1), 02OM00904: nhận 30 (Lô LOT-02OM00904-20261126, Vị trí KHO-A1), 02OM00905: nhận 30 (Lô LOT-02OM00905-20261126, Vị trí KHO-A1), 02OM00940: nhận 30 (Lô LOT-02OM00940-20261126, Vị trí KHO-A1), 02OM00941: nhận 30 (Lô LOT-02OM00941-20261126, Vị trí KHO-A1), 02OM00941Z: nhận 30 (Lô LOT-02OM00941Z-20261126, Vị trí KHO-A1), 02XX00090: nhận 30 (Lô LOT-02XX00090-20261126, Vị trí KHO-A1), 02XX00116: nhận 30 (Lô LOT-02XX00116-20261126, Vị trí KHO-A1), 02XX00132: nhận 30 (Lô LOT-02XX00132-20261126, Vị trí KHO-A1), 02XX00150: nhận 30 (Lô LOT-02XX00150-20261126, Vị trí KHO-A1), 02XX00167: nhận 30 (Lô LOT-02XX00167-20261126, Vị trí KHO-A1), 02XX00168: nhận 30 (Lô LOT-02XX00168-20261126, Vị trí KHO-A1), 02XX00194: nhận 30 (Lô LOT-02XX00194-20261126, Vị trí KHO-A1), 02XX00203: nhận 30 (Lô LOT-02XX00203-20261126, Vị trí KHO-A1), 02XX00205: nhận 30 (Lô LOT-02XX00205-20261126, Vị trí KHO-A1), 02XX00215: nhận 30 (Lô LOT-02XX00215-20261126, Vị trí KHO-A1), 02XX00223: nhận 30 (Lô LOT-02XX00223-20261126, Vị trí KHO-A1), 02XX00225: nhận 30 (Lô LOT-02XX00225-20261126, Vị trí KHO-A1), 02XX00226: nhận 30 (Lô LOT-02XX00226-20261126, Vị trí KHO-A1), 02XX00227: nhận 30 (Lô LOT-02XX00227-20261126, Vị trí KHO-A1), 02XX00229: nhận 30 (Lô LOT-02XX00229-20261126, Vị trí KHO-A1), 02XX00238: nhận 30 (Lô LOT-02XX00238-20261126, Vị trí KHO-A1), 02XX00244: nhận 30 (Lô LOT-02XX00244-20261126, Vị trí KHO-A1), 02XX00252: nhận 30 (Lô LOT-02XX00252-20261126, Vị trí KHO-A1), 02XX00253: nhận 30 (Lô LOT-02XX00253-20261126, Vị trí KHO-A1), 02XX00267: nhận 30 (Lô LOT-02XX00267-20261126, Vị trí KHO-A1), 02XX00275: nhận 30 (Lô LOT-02XX00275-20261126, Vị trí KHO-A1), 02XX00281: nhận 30 (Lô LOT-02XX00281-20261126, Vị trí KHO-A1), 02XX00282: nhận 30 (Lô LOT-02XX00282-20261126, Vị trí KHO-A1), 02XX00287: nhận 30 (Lô LOT-02XX00287-20261126, Vị trí KHO-A1), 02XX00312: nhận 30 (Lô LOT-02XX00312-20261126, Vị trí KHO-A1), 03CA00015: nhận 30 (Lô LOT-03CA00015-20261126, Vị trí KHO-A1), 03GV00048: nhận 30 (Lô LOT-03GV00048-20261126, Vị trí KHO-A1), 03HG00134: nhận 30 (Lô LOT-03HG00134-20261126, Vị trí KHO-A1), 03HG00156: nhận 30 (Lô LOT-03HG00156-20261126, Vị trí KHO-A1), 03HG00191: nhận 30 (Lô LOT-03HG00191-20261126, Vị trí KHO-A1), 03MR00009: nhận 30 (Lô LOT-03MR00009-20261126, Vị trí KHO-A1), 03MR00011: nhận 30 (Lô LOT-03MR00011-20261126, Vị trí KHO-A1), 03MR00024: nhận 30 (Lô LOT-03MR00024-20261126, Vị trí KHO-A1), 03MR00034: nhận 30 (Lô LOT-03MR00034-20261126, Vị trí KHO-A1), 03NM00521: nhận 30 (Lô LOT-03NM00521-20261126, Vị trí KHO-A1), 03NM00523: nhận 30 (Lô LOT-03NM00523-20261126, Vị trí KHO-A1), 03NM00601: nhận 30 (Lô LOT-03NM00601-20261126, Vị trí KHO-A1), 03NM00684: nhận 30 (Lô LOT-03NM00684-20261126, Vị trí KHO-A1), 03NM00692: nhận 30 (Lô LOT-03NM00692-20261126, Vị trí KHO-A1), 03NM00731: nhận 30 (Lô LOT-03NM00731-20261126, Vị trí KHO-A1), 03NM00734: nhận 30 (Lô LOT-03NM00734-20261126, Vị trí KHO-A1), 03NM00786: nhận 30 (Lô LOT-03NM00786-20261126, Vị trí KHO-A1), 03NM00790: nhận 30 (Lô LOT-03NM00790-20261126, Vị trí KHO-A1), 03NM00816: nhận 30 (Lô LOT-03NM00816-20261126, Vị trí KHO-A1), 03NM00870: nhận 30 (Lô LOT-03NM00870-20261126, Vị trí KHO-A1), 03NM00881: nhận 30 (Lô LOT-03NM00881-20261126, Vị trí KHO-A1), 03NM00882: nhận 30 (Lô LOT-03NM00882-20261126, Vị trí KHO-A1), 03NM00883: nhận 30 (Lô LOT-03NM00883-20261126, Vị trí KHO-A1), 03NM00912: nhận 30 (Lô LOT-03NM00912-20261126, Vị trí KHO-A1)'),(19,7,NULL,'PENDING_APPROVAL',7,'2026-11-29 14:49:24.682','Gửi Admin duyệt'),(20,7,'PENDING_APPROVAL','WAITING_RECEIVE',1,'2026-11-29 14:49:24.682','Admin phê duyệt & bù trừ THKM-202609-9001'),(21,7,'WAITING_RECEIVE','COMPLETED',8,'2026-11-29 14:49:24.682','Hoàn tất nhập kho'),(22,8,NULL,'PENDING_APPROVAL',18,'2026-11-29 14:49:24.717','Gửi Admin duyệt'),(23,8,'PENDING_APPROVAL','WAITING_RECEIVE',1,'2026-11-29 14:49:24.717','Admin phê duyệt đặt hàng NCC'),(24,9,NULL,'PENDING_APPROVAL',7,'2026-11-29 14:49:24.729','NPP gửi đơn lên Công ty chủ quản (Admin) phê duyệt'),(25,10,NULL,'PENDING_APPROVAL',20,'2026-11-29 14:49:24.739','NPP gửi đơn lên Công ty chủ quản (Admin) phê duyệt'),(26,11,NULL,'PENDING_APPROVAL',18,'2026-11-29 14:49:24.755','NPP gửi Admin duyệt'),(27,11,'PENDING_APPROVAL','REJECTED',1,'2026-11-29 14:49:24.755','Admin không duyệt đơn PO. Lý do: Số lượng đặt vượt định mức tồn kho an toàn khu vực Miền Bắc 30%, đề nghị giảm SL để tránh đọng vốn.'),(28,10,'PENDING_APPROVAL','WAITING_RECEIVE',1,'2026-12-03 05:07:32.703','Admin phê duyệt đặt hàng NCC, tự động lập chuyến nhập kho TRIP-IN-20261203-2756'),(29,9,'PENDING_APPROVAL','WAITING_RECEIVE',1,'2026-12-03 05:07:36.069','Admin phê duyệt đặt hàng NCC, tự động lập chuyến nhập kho TRIP-IN-20261203-8980 · Tự động trừ thu hồi KM (THKM-202610-9002): Tiền -385.000 đ, Hàng bù KM -424.000 đ');
/*!40000 ALTER TABLE `purchase_order_status_history` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purchase_orders`
--

DROP TABLE IF EXISTS `purchase_orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_orders` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `po_code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `distributor_id` bigint NOT NULL,
  `warehouse_id` bigint NOT NULL,
  `supplier_id` bigint DEFAULT NULL,
  `status` enum('DRAFT','PENDING_APPROVAL','WAITING_RECEIVE','PARTIALLY_RECEIVED','COMPLETED','REJECTED','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DRAFT',
  `expected_date` date DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `cancel_reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `close_reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `delivery_trip_id` bigint DEFAULT NULL,
  `sales_order_id` bigint DEFAULT NULL,
  `created_by` bigint DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL,
  `promo_cash_deducted` decimal(14,2) NOT NULL DEFAULT '0.00',
  `promo_goods_deducted` decimal(14,2) NOT NULL DEFAULT '0.00',
  `approved_at` datetime(3) DEFAULT NULL,
  `approved_by` bigint DEFAULT NULL,
  `rejection_reason` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  UNIQUE KEY `purchase_orders_po_code_key` (`po_code`),
  UNIQUE KEY `purchase_orders_sales_order_id_key` (`sales_order_id`),
  KEY `purchase_orders_distributor_id_status_idx` (`distributor_id`,`status`),
  KEY `purchase_orders_warehouse_id_fkey` (`warehouse_id`),
  KEY `purchase_orders_supplier_id_fkey` (`supplier_id`),
  KEY `purchase_orders_delivery_trip_id_fkey` (`delivery_trip_id`),
  KEY `purchase_orders_created_by_fkey` (`created_by`),
  KEY `purchase_orders_approved_by_fkey` (`approved_by`),
  CONSTRAINT `purchase_orders_approved_by_fkey` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `purchase_orders_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `purchase_orders_delivery_trip_id_fkey` FOREIGN KEY (`delivery_trip_id`) REFERENCES `delivery_trips` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `purchase_orders_distributor_id_fkey` FOREIGN KEY (`distributor_id`) REFERENCES `distributors` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `purchase_orders_sales_order_id_fkey` FOREIGN KEY (`sales_order_id`) REFERENCES `sales_orders` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `purchase_orders_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `purchase_orders_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_orders`
--

LOCK TABLES `purchase_orders` WRITE;
/*!40000 ALTER TABLE `purchase_orders` DISABLE KEYS */;
INSERT INTO `purchase_orders` VALUES (1,'PO-20261125-8647',1,1,3,'COMPLETED','2026-11-28',NULL,NULL,NULL,NULL,NULL,NULL,'2026-11-25 20:39:34.407','2026-11-25 20:39:55.020',0.00,0.00,NULL,NULL,NULL),(4,'PO-20261126-63700',1,1,3,'COMPLETED','2026-11-29',NULL,NULL,NULL,7,NULL,NULL,'2026-11-26 13:54:41.282','2026-11-26 13:55:28.820',0.00,0.00,NULL,NULL,NULL),(7,'PO-202610-9001',1,1,3,'COMPLETED','2026-10-12','Đơn nhập tháng 10 đã đối soát bù trừ thu hồi KM tháng 09',NULL,NULL,NULL,NULL,7,'2026-11-29 14:49:24.682','2026-11-29 14:49:24.682',280000.00,212000.00,'2026-10-08 10:00:00.000',1,NULL),(8,'PO-202611-9002',2,2,3,'WAITING_RECEIVE','2026-12-01','Admin đã duyệt đơn nhập bổ sung Miền Bắc',NULL,NULL,10,NULL,18,'2026-11-29 14:49:24.717','2026-11-29 14:49:24.717',0.00,0.00,'2026-11-28 14:49:24.215',1,NULL),(9,'PO-202611-9003',1,1,3,'WAITING_RECEIVE','2026-12-02','Đơn nhập bổ sung tháng 11 NPP Test (sẽ tự trừ THKM-202610-9002 khi Admin duyệt)',NULL,NULL,14,NULL,7,'2026-11-29 14:49:24.729','2026-12-03 05:07:36.062',385000.00,424000.00,'2026-12-03 05:07:36.031',1,NULL),(10,'PO-202611-9004',8,8,1,'WAITING_RECEIVE','2026-12-02','NPP Đà Nẵng đề xuất nhập đợt 1 tháng 11',NULL,NULL,13,NULL,20,'2026-11-29 14:49:24.739','2026-12-03 05:07:32.687',0.00,0.00,'2026-12-03 05:07:32.669',1,NULL),(11,'PO-202611-9005',2,2,3,'REJECTED','2026-12-03','Đơn đề xuất nhập số lượng lớn cuối tháng',NULL,NULL,NULL,NULL,18,'2026-11-29 14:49:24.755','2026-11-29 14:49:24.755',0.00,0.00,'2026-11-28 14:49:24.215',1,'Số lượng đặt vượt định mức tồn kho an toàn khu vực Miền Bắc 30%, đề nghị giảm SL để tránh đọng vốn.');
/*!40000 ALTER TABLE `purchase_orders` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purchase_return_items`
--

DROP TABLE IF EXISTS `purchase_return_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_return_items` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `purchase_return_id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  `quantity` decimal(14,2) NOT NULL,
  `confirmed_price` decimal(14,2) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `purchase_return_items_purchase_return_id_fkey` (`purchase_return_id`),
  KEY `purchase_return_items_product_id_fkey` (`product_id`),
  CONSTRAINT `purchase_return_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `purchase_return_items_purchase_return_id_fkey` FOREIGN KEY (`purchase_return_id`) REFERENCES `purchase_returns` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_return_items`
--

LOCK TABLES `purchase_return_items` WRITE;
/*!40000 ALTER TABLE `purchase_return_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `purchase_return_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purchase_returns`
--

DROP TABLE IF EXISTS `purchase_returns`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_returns` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `por_code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `distributor_id` bigint NOT NULL,
  `supplier_id` bigint NOT NULL,
  `warehouse_id` bigint NOT NULL,
  `status` enum('DRAFT','WAITING_APPROVAL','WAITING_PRICE','CONFIRMED','SO_CREATED','COMPLETED','REJECTED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DRAFT',
  `expected_date` date DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `purchase_returns_por_code_key` (`por_code`),
  KEY `purchase_returns_distributor_id_status_idx` (`distributor_id`,`status`),
  KEY `purchase_returns_supplier_id_fkey` (`supplier_id`),
  KEY `purchase_returns_warehouse_id_fkey` (`warehouse_id`),
  CONSTRAINT `purchase_returns_distributor_id_fkey` FOREIGN KEY (`distributor_id`) REFERENCES `distributors` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `purchase_returns_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `purchase_returns_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_returns`
--

LOCK TABLES `purchase_returns` WRITE;
/*!40000 ALTER TABLE `purchase_returns` DISABLE KEYS */;
/*!40000 ALTER TABLE `purchase_returns` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `retailers`
--

DROP TABLE IF EXISTS `retailers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `retailers` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `distributor_id` bigint NOT NULL,
  `code` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `address` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` tinyint(1) NOT NULL DEFAULT '1',
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `credit_limit` decimal(14,2) DEFAULT NULL,
  `payment_term_days` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `retailers_distributor_id_code_key` (`distributor_id`,`code`),
  CONSTRAINT `retailers_distributor_id_fkey` FOREIGN KEY (`distributor_id`) REFERENCES `distributors` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `retailers`
--

LOCK TABLES `retailers` WRITE;
/*!40000 ALTER TABLE `retailers` DISABLE KEYS */;
INSERT INTO `retailers` VALUES (1,1,'DL-001','Tạp Hóa Minh Phát','124 Hai Bà Trưng, Phường Đa Kao, Quận 1, TP.HCM','0901234567',1,10.7875300,106.6952100,NULL,NULL),(2,1,'DL-002','Cửa Hàng Bách Hóa Cô Ba','45 Lê Văn Sỹ, Phường 13, Quận 3, TP.HCM','0912345678',1,10.7834500,106.6781200,NULL,NULL),(3,1,'DL-003','Siêu Thị Mini Tiện Lợi','789 Nguyễn Thị Thập, Phường Tân Phong, Quận 7, TP.HCM','0923456789',1,10.7430100,106.7167500,NULL,NULL),(4,1,'DL-004','Đại Lý Nước Giải Khát Hòa Bình','22 Bạch Đằng, Phường 24, Quận Bình Thạnh, TP.HCM','0934567890',1,10.8018700,106.7213400,NULL,NULL),(5,1,'DL-005','Cửa Hàng Tiện Ích 24/7 An Lộc','56 Trường Chinh, Phường 15, Quận Tân Bình, TP.HCM','0945678901',1,10.8045600,106.6548300,NULL,NULL),(10,2,'DL-MB-01','Siêu Thị Mini Hải Đăng','Cầu Giấy, Hà Nội','0981111222',1,NULL,NULL,50000000.00,15),(11,2,'DL-MB-02','Tạp Hóa Lan Anh','Đống Đa, Hà Nội','0982222333',1,NULL,NULL,50000000.00,15),(12,8,'DL-MT-01','Chuỗi Cửa Hàng Sông Hàn','Hải Châu, Đà Nẵng','0935111222',1,NULL,NULL,50000000.00,15),(13,8,'DL-MT-02','Đại Lý Hùng Vương','Thanh Khê, Đà Nẵng','0935222333',1,NULL,NULL,50000000.00,15),(14,1,'RETAILER_CONSUMER','Khách hàng Cá nhân (B2C)','Hệ thống Web Bán Hàng','1900-0000',1,NULL,NULL,NULL,NULL);
/*!40000 ALTER TABLE `retailers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `role_permissions`
--

DROP TABLE IF EXISTS `role_permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `role_permissions` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `role_id` bigint NOT NULL,
  `permission_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `role_permissions_role_id_permission_id_key` (`role_id`,`permission_id`),
  KEY `role_permissions_permission_id_fkey` (`permission_id`),
  CONSTRAINT `role_permissions_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `role_permissions_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=189 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `role_permissions`
--

LOCK TABLES `role_permissions` WRITE;
/*!40000 ALTER TABLE `role_permissions` DISABLE KEYS */;
INSERT INTO `role_permissions` VALUES (135,1,1),(136,1,5),(137,1,7),(138,1,8),(140,1,13),(141,1,14),(142,1,15),(143,1,17),(130,1,18),(129,1,22),(131,1,23),(144,1,24),(133,1,28),(134,1,29),(132,1,30),(145,1,31),(146,1,32),(124,1,33),(125,1,34),(126,1,35),(128,1,36),(127,1,37),(139,1,38),(183,2,1),(184,2,2),(185,2,15),(186,2,28),(187,3,24),(188,3,26),(175,4,8),(176,4,11),(177,4,15),(178,4,18),(179,4,20),(180,4,21),(181,4,24),(182,4,28),(147,5,1),(148,5,2),(149,5,3),(150,5,4),(151,5,5),(152,5,6),(153,5,7),(154,5,8),(155,5,9),(156,5,10),(157,5,12),(158,5,13),(159,5,14),(160,5,15),(161,5,16),(162,5,17),(163,5,18),(164,5,19),(165,5,21),(166,5,23),(167,5,24),(168,5,25),(169,5,27),(170,5,28),(171,5,29),(173,5,31),(174,5,32),(172,5,36);
/*!40000 ALTER TABLE `role_permissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `roles`
--

DROP TABLE IF EXISTS `roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `roles` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `roles_code_key` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `roles`
--

LOCK TABLES `roles` WRITE;
/*!40000 ALTER TABLE `roles` DISABLE KEYS */;
INSERT INTO `roles` VALUES (1,'ADMIN','Quản trị viên hệ thống','2026-11-25 19:58:02.016'),(2,'SALES','Đại diện kinh doanh (VNBH)','2026-11-25 19:58:02.032'),(3,'DRIVER','Nhân viên giao hàng (NVGH/Tài xế)','2026-11-25 19:58:02.047'),(4,'WAREHOUSE_KEEPER','Thủ kho','2026-11-25 19:58:02.058'),(5,'ACCOUNTANT','Kế toán viên NPP','2026-11-25 20:08:44.538');
/*!40000 ALTER TABLE `roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sales_order_item_allocations`
--

DROP TABLE IF EXISTS `sales_order_item_allocations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sales_order_item_allocations` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `sales_order_item_id` bigint NOT NULL,
  `lot_id` bigint NOT NULL,
  `quantity` decimal(14,2) NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `sales_order_item_allocations_sales_order_item_id_fkey` (`sales_order_item_id`),
  KEY `sales_order_item_allocations_lot_id_fkey` (`lot_id`),
  CONSTRAINT `sales_order_item_allocations_lot_id_fkey` FOREIGN KEY (`lot_id`) REFERENCES `stock_lots` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `sales_order_item_allocations_sales_order_item_id_fkey` FOREIGN KEY (`sales_order_item_id`) REFERENCES `sales_order_items` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sales_order_item_allocations`
--

LOCK TABLES `sales_order_item_allocations` WRITE;
/*!40000 ALTER TABLE `sales_order_item_allocations` DISABLE KEYS */;
INSERT INTO `sales_order_item_allocations` VALUES (1,12,205,10.00,'2026-11-25 20:47:20.833'),(2,4,216,2.00,'2026-11-26 14:12:55.776'),(3,41,214,22.00,'2026-12-01 14:48:00.694'),(4,40,216,20.00,'2026-12-01 14:48:00.708'),(6,42,214,18.00,'2026-12-03 05:06:01.586'),(7,44,206,3.00,'2026-12-03 05:06:01.599');
/*!40000 ALTER TABLE `sales_order_item_allocations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sales_order_items`
--

DROP TABLE IF EXISTS `sales_order_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sales_order_items` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `sales_order_id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  `quantity` decimal(14,2) NOT NULL,
  `delivered_quantity` decimal(14,2) DEFAULT NULL,
  `failed_quantity` decimal(14,2) DEFAULT '0.00',
  `unit_price` decimal(14,2) NOT NULL,
  `is_promotion` tinyint(1) NOT NULL DEFAULT '0',
  `applied_promotion_id` bigint DEFAULT NULL,
  `discount_amount` decimal(14,2) NOT NULL DEFAULT '0.00',
  PRIMARY KEY (`id`),
  UNIQUE KEY `sales_order_items_sales_order_id_product_id_is_promotion_key` (`sales_order_id`,`product_id`,`is_promotion`),
  KEY `sales_order_items_product_id_fkey` (`product_id`),
  KEY `sales_order_items_applied_promotion_id_fkey` (`applied_promotion_id`),
  CONSTRAINT `sales_order_items_applied_promotion_id_fkey` FOREIGN KEY (`applied_promotion_id`) REFERENCES `promotions` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `sales_order_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `sales_order_items_sales_order_id_fkey` FOREIGN KEY (`sales_order_id`) REFERENCES `sales_orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=45 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sales_order_items`
--

LOCK TABLES `sales_order_items` WRITE;
/*!40000 ALTER TABLE `sales_order_items` DISABLE KEYS */;
INSERT INTO `sales_order_items` VALUES (1,1,2,0.00,NULL,0.00,265000.00,0,NULL,0.00),(2,1,4,2.00,NULL,0.00,2733.33,0,NULL,0.00),(4,2,4,2.00,2.00,0.00,2733.33,0,NULL,0.00),(5,3,1,4.00,4.00,0.00,265000.00,0,NULL,0.00),(6,3,5,6.00,6.00,0.00,2733.33,0,NULL,0.00),(7,4,2,8.00,NULL,0.00,265000.00,0,NULL,0.00),(8,4,4,5.00,NULL,0.00,2733.33,0,NULL,0.00),(9,5,1,12.00,NULL,0.00,265000.00,0,NULL,0.00),(10,6,3,15.00,NULL,0.00,8000.00,0,NULL,0.00),(11,7,4,3.00,NULL,0.00,2733.33,0,NULL,0.00),(12,8,68,10.00,10.00,0.00,95000.00,0,NULL,0.00),(21,13,3,20.00,20.00,0.00,265000.00,0,10,280000.00),(22,13,3,1.00,1.00,0.00,0.00,1,9,0.00),(23,14,3,15.00,15.00,0.00,265000.00,0,10,225000.00),(24,14,3,2.00,2.00,0.00,0.00,1,9,0.00),(25,15,3,18.00,18.00,0.00,265000.00,0,NULL,0.00),(26,16,3,12.00,12.00,0.00,265000.00,0,NULL,0.00),(27,17,3,10.00,10.00,0.00,265000.00,0,NULL,0.00),(28,18,3,24.00,24.00,0.00,265000.00,0,10,360000.00),(29,18,4,100.00,100.00,0.00,8000.00,0,NULL,0.00),(30,18,3,1.00,1.00,0.00,0.00,1,9,0.00),(31,19,3,14.00,14.00,0.00,265000.00,0,NULL,0.00),(32,20,3,20.00,20.00,0.00,265000.00,0,10,318000.00),(33,20,3,2.00,2.00,0.00,0.00,1,9,0.00),(34,21,3,16.00,16.00,0.00,265000.00,0,NULL,0.00),(35,21,6,200.00,200.00,0.00,2733.00,0,NULL,0.00),(36,22,3,120.00,120.00,0.00,265000.00,0,NULL,0.00),(37,22,4,500.00,500.00,0.00,8000.00,0,NULL,0.00),(38,23,3,90.00,90.00,0.00,265000.00,0,NULL,0.00),(39,24,3,65.00,65.00,0.00,265000.00,0,NULL,0.00),(40,25,4,20.00,20.00,0.00,2733.33,0,NULL,0.00),(41,25,1,22.00,7.00,15.00,265000.00,0,NULL,0.00),(42,26,1,18.00,NULL,0.00,265000.00,0,12,143100.00),(43,27,77,25.00,NULL,0.00,75600.00,0,12,63504.00),(44,26,139,3.00,NULL,0.00,552000.00,0,NULL,0.00);
/*!40000 ALTER TABLE `sales_order_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sales_orders`
--

DROP TABLE IF EXISTS `sales_orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sales_orders` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `order_code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `distributor_id` bigint NOT NULL,
  `retailer_id` bigint NOT NULL,
  `warehouse_id` bigint NOT NULL,
  `order_type` enum('IMMEDIATE','LATER') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'LATER',
  `status` enum('PENDING','SUBMITTED','ALLOCATED','SHIPPED','DELIVERED','DELIVERY_FAILED','INVOICED','PAID','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `delivery_trip_id` bigint DEFAULT NULL,
  `created_by` bigint DEFAULT NULL,
  `customer_id` bigint DEFAULT NULL,
  `delivery_notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sales_orders_order_code_key` (`order_code`),
  KEY `sales_orders_distributor_id_status_idx` (`distributor_id`,`status`),
  KEY `sales_orders_created_at_idx` (`created_at`),
  KEY `sales_orders_retailer_id_fkey` (`retailer_id`),
  KEY `sales_orders_warehouse_id_fkey` (`warehouse_id`),
  KEY `sales_orders_delivery_trip_id_fkey` (`delivery_trip_id`),
  KEY `sales_orders_created_by_fkey` (`created_by`),
  KEY `sales_orders_customer_id_fkey` (`customer_id`),
  CONSTRAINT `sales_orders_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `sales_orders_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customer_accounts` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `sales_orders_delivery_trip_id_fkey` FOREIGN KEY (`delivery_trip_id`) REFERENCES `delivery_trips` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `sales_orders_distributor_id_fkey` FOREIGN KEY (`distributor_id`) REFERENCES `distributors` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `sales_orders_retailer_id_fkey` FOREIGN KEY (`retailer_id`) REFERENCES `retailers` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `sales_orders_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=28 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sales_orders`
--

LOCK TABLES `sales_orders` WRITE;
/*!40000 ALTER TABLE `sales_orders` DISABLE KEYS */;
INSERT INTO `sales_orders` VALUES (1,'SO-20260909-0001',1,1,1,'LATER','PENDING',NULL,2,NULL,NULL,'2026-09-09 08:15:00.000','2026-11-25 20:09:30.022'),(2,'SO-20260909-0002',1,2,1,'LATER','DELIVERED',4,3,NULL,'Giao hàng thành công đủ 100%','2026-09-09 09:00:00.000','2026-12-01 06:03:38.958'),(3,'SO-20260909-0003',1,3,1,'LATER','PAID',3,2,NULL,'Xác nhận hoàn tất theo chuyến xe','2026-09-08 14:30:00.000','2026-11-27 07:15:21.487'),(4,'SO-20260909-0004',1,4,1,'LATER','DELIVERED',1,4,NULL,'Xác nhận hoàn tất theo chuyến xe','2026-09-08 10:00:00.000','2026-11-25 20:33:13.527'),(5,'SO-20260909-0005',1,5,1,'LATER','DELIVERED',1,3,NULL,NULL,'2026-09-07 11:20:00.000','2026-11-25 20:09:30.114'),(6,'SO-20260909-0006',1,1,1,'IMMEDIATE','PAID',2,2,NULL,NULL,'2026-09-06 09:10:00.000','2026-11-25 20:09:30.131'),(7,'SO-20260909-0007',1,2,1,'LATER','CANCELLED',NULL,4,NULL,NULL,'2026-09-08 16:00:00.000','2026-11-25 20:09:30.149'),(8,'SO-20261125-18827',1,2,1,'LATER','DELIVERED',4,1,NULL,'Giao hàng thành công đủ 100%','2026-11-25 20:47:14.007','2026-12-01 06:03:41.590'),(13,'SO-202609-1001',1,1,1,'LATER','PAID',NULL,7,NULL,NULL,'2026-09-12 09:00:00.000','2026-11-29 14:49:24.289'),(14,'SO-202610-1002',1,2,1,'LATER','PAID',NULL,7,NULL,NULL,'2026-10-10 09:30:00.000','2026-11-29 14:49:24.333'),(15,'SO-202610-1003',1,3,1,'LATER','PAID',NULL,7,NULL,NULL,'2026-10-20 14:00:00.000','2026-11-29 14:49:24.367'),(16,'SO-202610-AR35',1,4,1,'LATER','INVOICED',NULL,7,NULL,NULL,'2026-10-05 14:49:24.215','2026-11-29 14:49:24.395'),(17,'SO-202611-AR20',1,5,1,'LATER','INVOICED',NULL,7,NULL,NULL,'2026-10-24 14:49:24.215','2026-11-29 14:49:24.427'),(18,'SO-202610-2001',2,10,2,'LATER','PAID',NULL,19,NULL,NULL,'2026-10-14 10:00:00.000','2026-11-29 14:49:24.450'),(19,'SO-202611-AR08',2,11,2,'LATER','INVOICED',NULL,19,NULL,NULL,'2026-11-06 14:49:24.215','2026-11-29 14:49:24.480'),(20,'SO-202610-3001',8,12,8,'LATER','PAID',NULL,21,NULL,NULL,'2026-10-16 08:45:00.000','2026-11-29 14:49:24.505'),(21,'SO-202611-3002',8,13,8,'LATER','INVOICED',NULL,21,NULL,NULL,'2026-11-26 14:49:24.215','2026-11-29 14:49:24.534'),(22,'SO-202611-1009',1,1,1,'LATER','PAID',NULL,7,NULL,NULL,'2026-11-15 09:00:00.000','2026-11-29 14:51:48.027'),(23,'SO-202611-2009',2,10,2,'LATER','PAID',NULL,19,NULL,NULL,'2026-11-14 09:00:00.000','2026-11-29 14:51:48.058'),(24,'SO-202611-3009',8,12,8,'LATER','PAID',NULL,21,NULL,NULL,'2026-11-18 09:00:00.000','2026-11-29 14:51:48.082'),(25,'R-20261201-39519',1,14,1,'LATER','DELIVERED',12,NULL,1,'Giao một phần (Thực giao: 27 thùng, rớt: 15 thùng). Lý do: Khách hang nhận 1 phần do thiếu vốn','2026-12-01 14:46:52.433','2026-12-01 14:49:47.757'),(26,'R-20261203-77079',1,14,1,'LATER','ALLOCATED',NULL,NULL,1,'[Đơn Web Portal - Khách Cá Nhân] | Người đặt: Nguyễn Văn A (0378113717) | Địa chỉ nhận: VN | Hình thức thanh toán: COD (Tiền mặt khi nhận) | Khuyến mãi: Chiết khấu Bậc 1 — Đơn từ 2 triệu giảm 3%','2026-12-03 04:49:18.839','2026-12-03 05:06:01.603'),(27,'SO-20261203-18677',1,2,1,'LATER','CANCELLED',NULL,1,NULL,NULL,'2026-12-03 04:51:59.888','2026-12-03 05:20:49.368');
/*!40000 ALTER TABLE `sales_orders` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sales_route_stops`
--

DROP TABLE IF EXISTS `sales_route_stops`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sales_route_stops` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `route_id` bigint NOT NULL,
  `retailer_id` bigint NOT NULL,
  `weekday` int NOT NULL,
  `visit_order` int NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  KEY `sales_route_stops_route_id_weekday_visit_order_idx` (`route_id`,`weekday`,`visit_order`),
  KEY `sales_route_stops_retailer_id_fkey` (`retailer_id`),
  CONSTRAINT `sales_route_stops_retailer_id_fkey` FOREIGN KEY (`retailer_id`) REFERENCES `retailers` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `sales_route_stops_route_id_fkey` FOREIGN KEY (`route_id`) REFERENCES `sales_routes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=23 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sales_route_stops`
--

LOCK TABLES `sales_route_stops` WRITE;
/*!40000 ALTER TABLE `sales_route_stops` DISABLE KEYS */;
INSERT INTO `sales_route_stops` VALUES (12,1,1,1,1),(13,1,2,1,2),(14,1,1,4,1),(15,1,2,4,2),(16,2,3,2,1),(17,2,4,2,2),(18,2,3,5,1),(19,2,4,5,2),(20,3,5,3,1),(21,3,5,6,1),(22,3,1,6,2);
/*!40000 ALTER TABLE `sales_route_stops` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sales_routes`
--

DROP TABLE IF EXISTS `sales_routes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sales_routes` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `distributor_id` bigint NOT NULL,
  `code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sales_rep_id` bigint NOT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `status` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sales_routes_code_key` (`code`),
  KEY `sales_routes_distributor_id_sales_rep_id_idx` (`distributor_id`,`sales_rep_id`),
  KEY `sales_routes_sales_rep_id_fkey` (`sales_rep_id`),
  CONSTRAINT `sales_routes_distributor_id_fkey` FOREIGN KEY (`distributor_id`) REFERENCES `distributors` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `sales_routes_sales_rep_id_fkey` FOREIGN KEY (`sales_rep_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sales_routes`
--

LOCK TABLES `sales_routes` WRITE;
/*!40000 ALTER TABLE `sales_routes` DISABLE KEYS */;
INSERT INTO `sales_routes` VALUES (1,1,'RT-001','Tuyến Quận 1 - 3',2,NULL,1,'2026-11-25 19:58:02.348','2026-11-25 20:09:29.971'),(2,1,'RT-002','Tuyến Quận 7 - Bình Thạnh',3,NULL,1,'2026-11-25 19:58:02.361','2026-11-25 20:09:29.983'),(3,1,'RT-003','Tuyến Tân Bình',4,NULL,1,'2026-11-25 19:58:02.370','2026-11-25 20:09:29.993');
/*!40000 ALTER TABLE `sales_routes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_balances`
--

DROP TABLE IF EXISTS `stock_balances`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_balances` (
  `lot_id` bigint NOT NULL,
  `quantity_on_hand` decimal(14,2) NOT NULL DEFAULT '0.00',
  `quantity_reserved` decimal(14,2) NOT NULL DEFAULT '0.00',
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`lot_id`),
  CONSTRAINT `stock_balances_lot_id_fkey` FOREIGN KEY (`lot_id`) REFERENCES `stock_lots` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_balances`
--

LOCK TABLES `stock_balances` WRITE;
/*!40000 ALTER TABLE `stock_balances` DISABLE KEYS */;
INSERT INTO `stock_balances` VALUES (1,1116.00,0.00,'2026-11-25 20:08:45.374'),(2,13.00,0.00,'2026-11-25 20:08:45.431'),(3,540.00,0.00,'2026-11-25 20:08:45.454'),(4,884.00,0.00,'2026-11-25 20:08:45.500'),(5,1500.00,0.00,'2026-11-25 20:08:45.547'),(6,12340.00,0.00,'2026-11-25 20:08:45.571'),(7,185.00,0.00,'2026-11-25 20:08:45.596'),(8,200.00,0.00,'2026-11-25 20:08:45.620'),(9,74164.00,0.00,'2026-11-25 20:08:45.644'),(10,3882.00,0.00,'2026-11-25 20:08:45.668'),(11,25454.00,0.00,'2026-11-25 20:08:45.693'),(12,33630.00,0.00,'2026-11-25 20:08:45.716'),(13,13107.00,0.00,'2026-11-25 20:08:45.765'),(14,11700.00,0.00,'2026-11-25 20:08:45.796'),(15,37350.00,0.00,'2026-11-25 20:08:45.818'),(16,274036.00,0.00,'2026-11-25 20:08:45.842'),(17,299670.00,0.00,'2026-11-25 20:08:45.869'),(18,30.00,0.00,'2026-11-25 20:08:45.895'),(19,4.00,0.00,'2026-11-25 20:08:45.926'),(20,43.00,0.00,'2026-11-25 20:08:45.954'),(21,541.00,0.00,'2026-11-25 20:08:46.013'),(22,1647.00,0.00,'2026-11-25 20:08:46.036'),(23,214.00,0.00,'2026-11-25 20:08:46.061'),(24,47.00,0.00,'2026-11-25 20:08:46.091'),(25,580.00,0.00,'2026-11-25 20:08:46.122'),(26,346.00,0.00,'2026-11-25 20:08:46.156'),(27,179.00,0.00,'2026-11-25 20:08:46.186'),(28,270.00,0.00,'2026-11-25 20:08:46.212'),(29,540.00,0.00,'2026-11-25 20:08:46.238'),(30,270.00,0.00,'2026-11-25 20:08:46.265'),(31,1001.00,0.00,'2026-11-25 20:08:46.295'),(32,120.00,0.00,'2026-11-25 20:08:46.354'),(33,2623.00,0.00,'2026-11-25 20:08:46.383'),(34,336.00,0.00,'2026-11-25 20:08:46.405'),(35,23517.00,0.00,'2026-11-25 20:08:46.431'),(36,26670.00,0.00,'2026-11-25 20:08:46.457'),(37,3510.00,0.00,'2026-11-25 20:08:46.483'),(38,8190.00,0.00,'2026-11-25 20:08:46.512'),(39,61.00,0.00,'2026-11-25 20:08:46.555'),(40,1320.00,0.00,'2026-11-25 20:08:46.609'),(41,210.00,0.00,'2026-11-25 20:08:46.636'),(42,6085.00,0.00,'2026-11-25 20:08:46.662'),(45,2354.00,0.00,'2026-11-25 20:08:46.744'),(46,12251.00,0.00,'2026-11-25 20:08:46.770'),(47,25800.00,0.00,'2026-11-25 20:08:46.794'),(48,3575.00,0.00,'2026-11-25 20:08:46.819'),(49,1026.00,0.00,'2026-11-25 20:08:46.840'),(50,770.00,0.00,'2026-11-25 20:08:46.863'),(51,24000.00,0.00,'2026-11-25 20:08:46.915'),(52,2579.00,0.00,'2026-11-25 20:08:46.940'),(53,3382.00,0.00,'2026-11-25 20:08:46.963'),(54,124.00,0.00,'2026-11-25 20:08:47.009'),(55,300.00,0.00,'2026-11-25 20:08:47.059'),(56,10800.00,0.00,'2026-11-25 20:08:47.083'),(57,60.00,0.00,'2026-11-25 20:08:47.107'),(58,2957.00,0.00,'2026-11-25 20:08:47.130'),(59,8100.00,0.00,'2026-11-25 20:08:47.153'),(60,840.00,0.00,'2026-11-25 20:08:47.179'),(61,2860.00,0.00,'2026-11-25 20:08:47.204'),(62,460.00,0.00,'2026-11-25 20:08:47.228'),(63,371.00,0.00,'2026-11-25 20:08:47.250'),(64,4592.00,0.00,'2026-11-25 20:08:47.274'),(65,1548.00,0.00,'2026-11-25 20:08:47.296'),(66,3168.00,0.00,'2026-11-25 20:08:47.318'),(67,337.00,0.00,'2026-11-25 20:08:47.340'),(68,11.00,0.00,'2026-11-25 20:08:47.368'),(69,108.00,0.00,'2026-11-25 20:08:47.391'),(70,44.00,0.00,'2026-11-25 20:08:47.413'),(77,240000.00,0.00,'2026-11-25 20:08:47.565'),(78,72.00,0.00,'2026-11-25 20:08:47.589'),(79,236125.00,0.00,'2026-11-25 20:08:47.612'),(80,240000.00,0.00,'2026-11-25 20:08:47.634'),(81,209.00,0.00,'2026-11-25 20:08:47.655'),(82,359.00,0.00,'2026-11-25 20:08:47.682'),(83,24.00,0.00,'2026-11-25 20:08:47.704'),(84,172.00,0.00,'2026-11-25 20:08:47.730'),(85,5197.00,0.00,'2026-11-25 20:08:47.752'),(86,535.00,0.00,'2026-11-25 20:08:47.775'),(90,1.00,0.00,'2026-11-25 20:08:47.869'),(91,20.00,0.00,'2026-11-25 20:08:47.895'),(92,96.00,0.00,'2026-11-25 20:08:47.919'),(93,283.00,0.00,'2026-11-25 20:08:47.941'),(94,213.00,0.00,'2026-11-25 20:08:47.968'),(95,11.00,0.00,'2026-11-25 20:08:47.993'),(96,72.00,0.00,'2026-11-25 20:08:48.017'),(98,120.00,0.00,'2026-11-25 20:08:48.089'),(99,14312.00,0.00,'2026-11-25 20:08:48.115'),(100,2300.00,0.00,'2026-11-25 20:08:48.137'),(101,600.00,0.00,'2026-11-25 20:08:48.159'),(102,741.00,0.00,'2026-11-25 20:08:48.180'),(103,80.00,0.00,'2026-11-25 20:08:48.202'),(104,510.00,0.00,'2026-11-25 20:08:48.223'),(105,290.00,0.00,'2026-11-25 20:08:48.275'),(106,56.00,0.00,'2026-11-25 20:08:48.305'),(107,12.00,0.00,'2026-11-25 20:08:48.335'),(108,200.00,0.00,'2026-11-25 20:08:48.364'),(109,1.00,0.00,'2026-11-25 20:08:48.394'),(110,8.00,0.00,'2026-11-25 20:08:48.426'),(111,2.00,0.00,'2026-11-25 20:08:48.458'),(112,58.00,0.00,'2026-11-25 20:08:48.485'),(113,3.00,0.00,'2026-11-25 20:08:48.510'),(114,94.00,0.00,'2026-11-25 20:08:48.537'),(115,21.00,0.00,'2026-11-25 20:08:48.565'),(116,120.00,0.00,'2026-11-25 20:08:48.590'),(117,5.00,0.00,'2026-11-25 20:08:48.619'),(118,576.00,0.00,'2026-11-25 20:08:48.646'),(119,480.00,0.00,'2026-11-25 20:08:48.673'),(120,858.00,0.00,'2026-11-25 20:08:48.704'),(121,1920.00,0.00,'2026-11-25 20:08:48.736'),(122,384.00,0.00,'2026-11-25 20:08:48.766'),(123,2985.00,0.00,'2026-11-25 20:08:48.797'),(124,20.00,0.00,'2026-11-25 20:08:48.828'),(125,92.00,0.00,'2026-11-25 20:08:48.858'),(126,83.00,0.00,'2026-11-25 20:08:48.945'),(127,700.00,0.00,'2026-11-25 20:08:48.920'),(128,2992.00,0.00,'2026-11-25 20:08:48.973'),(129,1476.00,0.00,'2026-11-25 20:08:49.000'),(130,3420.00,0.00,'2026-11-25 20:08:49.029'),(131,38.00,0.00,'2026-11-25 20:08:49.059'),(132,6.00,0.00,'2026-11-25 20:08:49.087'),(133,8.00,0.00,'2026-11-25 20:08:49.136'),(134,11.00,0.00,'2026-11-25 20:08:49.160'),(135,50.00,0.00,'2026-11-25 20:08:49.210'),(136,1168.00,0.00,'2026-11-25 20:08:49.233'),(137,144.00,0.00,'2026-11-25 20:08:49.264'),(138,7344.00,0.00,'2026-11-25 20:08:49.296'),(139,1056.00,0.00,'2026-11-25 20:08:49.331'),(140,88.00,0.00,'2026-11-25 20:08:49.359'),(141,49.00,0.00,'2026-11-25 20:08:49.388'),(142,374.00,0.00,'2026-11-25 20:08:49.419'),(143,360.00,0.00,'2026-11-25 20:08:49.445'),(144,252.00,0.00,'2026-11-25 20:08:49.475'),(145,18.00,0.00,'2026-11-25 20:08:49.505'),(146,112.00,0.00,'2026-11-25 20:08:49.538'),(147,348.00,0.00,'2026-11-25 20:08:49.565'),(148,10.00,0.00,'2026-11-25 20:08:49.589'),(149,403.00,0.00,'2026-11-25 20:08:49.616'),(150,11.00,0.00,'2026-11-25 20:08:49.641'),(151,2.00,0.00,'2026-11-25 20:08:49.664'),(152,1505.00,0.00,'2026-11-25 20:08:49.685'),(153,198.00,0.00,'2026-11-25 20:08:49.709'),(154,361.00,0.00,'2026-11-25 20:08:49.734'),(155,195.00,0.00,'2026-11-25 20:08:49.759'),(156,13.00,0.00,'2026-11-25 20:08:49.782'),(157,12.00,0.00,'2026-11-25 20:08:49.806'),(158,6.00,0.00,'2026-11-25 20:08:49.829'),(159,373.00,0.00,'2026-11-25 20:08:49.853'),(160,13745.00,0.00,'2026-11-25 20:08:49.881'),(161,16110.00,0.00,'2026-11-25 20:08:49.914'),(162,5250.00,0.00,'2026-11-25 20:08:49.952'),(163,3990.00,0.00,'2026-11-25 20:08:49.989'),(164,543.00,0.00,'2026-11-25 20:08:50.021'),(165,591.00,0.00,'2026-11-25 20:08:50.064'),(166,3823.00,0.00,'2026-11-25 20:08:50.097'),(167,5787.00,0.00,'2026-11-25 20:08:50.130'),(168,215.00,0.00,'2026-11-25 20:08:50.162'),(169,2665.00,0.00,'2026-11-25 20:08:50.194'),(172,4500.00,0.00,'2026-11-25 20:09:28.091'),(173,3600.00,0.00,'2026-11-25 20:09:28.111'),(174,2700.00,0.00,'2026-11-25 20:09:28.130'),(175,6000.00,0.00,'2026-11-25 20:09:28.148'),(176,5400.00,0.00,'2026-11-25 20:09:28.167'),(177,3300.00,0.00,'2026-11-25 20:09:28.191'),(178,2850.00,0.00,'2026-11-25 20:09:28.208'),(179,2600.00,0.00,'2026-11-25 20:09:28.225'),(180,2300.00,0.00,'2026-11-25 20:09:28.241'),(181,6720.00,0.00,'2026-11-25 20:09:28.258'),(182,1360.00,0.00,'2026-11-25 20:09:28.275'),(183,2400.00,0.00,'2026-11-25 20:09:28.293'),(184,1920.00,0.00,'2026-11-25 20:09:28.310'),(185,3300.00,0.00,'2026-11-25 20:09:28.327'),(186,540.00,0.00,'2026-11-25 20:09:28.344'),(187,1320.00,0.00,'2026-11-25 20:09:28.361'),(188,1575.00,0.00,'2026-11-25 20:09:28.377'),(189,6000.00,0.00,'2026-11-25 20:09:28.392'),(190,2400.00,0.00,'2026-11-25 20:09:28.408'),(191,3360.00,0.00,'2026-11-25 20:09:28.425'),(192,2880.00,0.00,'2026-11-25 20:09:28.442'),(193,2250.00,0.00,'2026-11-25 20:09:28.459'),(194,2700.00,0.00,'2026-11-25 20:09:28.477'),(195,1320.00,0.00,'2026-11-25 20:09:28.493'),(196,1380.00,0.00,'2026-11-25 20:09:28.510'),(197,2280.00,0.00,'2026-11-25 20:09:28.525'),(198,2880.00,0.00,'2026-11-25 20:09:28.541'),(199,6000.00,0.00,'2026-11-25 20:09:28.557'),(200,4800.00,0.00,'2026-11-25 20:09:28.574'),(201,2000.00,0.00,'2026-11-25 20:09:28.592'),(202,2160.00,0.00,'2026-11-25 20:09:28.610'),(203,3360.00,0.00,'2026-11-25 20:09:28.627'),(204,3840.00,0.00,'2026-11-25 20:09:28.644'),(205,90.00,0.00,'2026-12-01 06:03:41.583'),(206,100.00,3.00,'2026-12-03 05:06:01.601'),(207,0.00,0.00,'2026-11-25 20:43:22.448'),(208,0.00,0.00,'2026-11-25 20:43:22.468'),(209,0.00,0.00,'2026-11-25 20:43:22.488'),(210,0.00,0.00,'2026-11-25 20:43:22.507'),(211,0.00,0.00,'2026-11-25 20:43:22.537'),(214,23.00,18.00,'2026-12-03 05:06:01.590'),(215,30.00,0.00,'2026-11-26 13:55:27.726'),(216,8.00,0.00,'2026-12-01 14:49:47.750'),(217,30.00,0.00,'2026-11-26 13:55:27.757'),(218,30.00,0.00,'2026-11-26 13:55:27.765'),(219,30.00,0.00,'2026-11-26 13:55:27.774'),(220,30.00,0.00,'2026-11-26 13:55:27.782'),(221,30.00,0.00,'2026-11-26 13:55:27.793'),(222,30.00,0.00,'2026-11-26 13:55:27.801'),(223,30.00,0.00,'2026-11-26 13:55:27.811'),(224,30.00,0.00,'2026-11-26 13:55:27.819'),(225,30.00,0.00,'2026-11-26 13:55:27.829'),(226,30.00,0.00,'2026-11-26 13:55:27.841'),(227,30.00,0.00,'2026-11-26 13:55:27.851'),(228,30.00,0.00,'2026-11-26 13:55:27.863'),(229,30.00,0.00,'2026-11-26 13:55:27.875'),(230,30.00,0.00,'2026-11-26 13:55:27.886'),(231,30.00,0.00,'2026-11-26 13:55:27.898'),(232,30.00,0.00,'2026-11-26 13:55:27.910'),(233,30.00,0.00,'2026-11-26 13:55:27.921'),(234,30.00,0.00,'2026-11-26 13:55:27.932'),(235,30.00,0.00,'2026-11-26 13:55:27.942'),(236,30.00,0.00,'2026-11-26 13:55:27.953'),(237,30.00,0.00,'2026-11-26 13:55:27.964'),(238,30.00,0.00,'2026-11-26 13:55:27.974'),(239,30.00,0.00,'2026-11-26 13:55:27.986'),(240,30.00,0.00,'2026-11-26 13:55:27.997'),(241,30.00,0.00,'2026-11-26 13:55:28.010'),(242,30.00,0.00,'2026-11-26 13:55:28.022'),(243,30.00,0.00,'2026-11-26 13:55:28.033'),(244,30.00,0.00,'2026-11-26 13:55:28.044'),(245,30.00,0.00,'2026-11-26 13:55:28.056'),(246,30.00,0.00,'2026-11-26 13:55:28.067'),(247,30.00,0.00,'2026-11-26 13:55:28.081'),(248,30.00,0.00,'2026-11-26 13:55:28.095'),(249,30.00,0.00,'2026-11-26 13:55:28.106'),(250,30.00,0.00,'2026-11-26 13:55:28.117'),(251,30.00,0.00,'2026-11-26 13:55:28.130'),(252,30.00,0.00,'2026-11-26 13:55:28.141'),(253,30.00,0.00,'2026-11-26 13:55:28.152'),(254,30.00,0.00,'2026-11-26 13:55:28.162'),(255,30.00,0.00,'2026-11-26 13:55:28.174'),(256,30.00,0.00,'2026-11-26 13:55:28.186'),(257,30.00,0.00,'2026-11-26 13:55:28.198'),(258,30.00,0.00,'2026-11-26 13:55:28.210'),(259,30.00,0.00,'2026-11-26 13:55:28.222'),(260,30.00,0.00,'2026-11-26 13:55:28.234'),(261,30.00,0.00,'2026-11-26 13:55:28.247'),(262,30.00,0.00,'2026-11-26 13:55:28.259'),(263,30.00,0.00,'2026-11-26 13:55:28.272'),(264,30.00,0.00,'2026-11-26 13:55:28.284'),(265,30.00,0.00,'2026-11-26 13:55:28.297'),(266,30.00,0.00,'2026-11-26 13:55:28.313'),(267,30.00,0.00,'2026-11-26 13:55:28.326'),(268,30.00,0.00,'2026-11-26 13:55:28.340'),(269,30.00,0.00,'2026-11-26 13:55:28.354'),(270,30.00,0.00,'2026-11-26 13:55:28.368'),(271,30.00,0.00,'2026-11-26 13:55:28.382'),(272,30.00,0.00,'2026-11-26 13:55:28.396'),(273,30.00,0.00,'2026-12-03 05:20:49.360'),(274,30.00,0.00,'2026-11-26 13:55:28.423'),(275,30.00,0.00,'2026-11-26 13:55:28.436'),(276,30.00,0.00,'2026-11-26 13:55:28.450'),(277,30.00,0.00,'2026-11-26 13:55:28.463'),(278,30.00,0.00,'2026-11-26 13:55:28.475'),(279,30.00,0.00,'2026-11-26 13:55:28.489'),(280,30.00,0.00,'2026-11-26 13:55:28.499'),(281,30.00,0.00,'2026-11-26 13:55:28.511'),(282,30.00,0.00,'2026-11-26 13:55:28.522'),(283,30.00,0.00,'2026-11-26 13:55:28.534'),(284,30.00,0.00,'2026-11-26 13:55:28.546'),(285,30.00,0.00,'2026-11-26 13:55:28.560'),(286,30.00,0.00,'2026-11-26 13:55:28.572'),(287,30.00,0.00,'2026-11-26 13:55:28.585'),(288,30.00,0.00,'2026-11-26 13:55:28.597'),(289,30.00,0.00,'2026-11-26 13:55:28.608'),(290,30.00,0.00,'2026-11-26 13:55:28.616'),(291,30.00,0.00,'2026-11-26 13:55:28.625'),(292,30.00,0.00,'2026-11-26 13:55:28.636'),(293,30.00,0.00,'2026-11-26 13:55:28.647'),(294,30.00,0.00,'2026-11-26 13:55:28.659'),(295,30.00,0.00,'2026-11-26 13:55:28.672'),(296,30.00,0.00,'2026-11-26 13:55:28.682'),(297,30.00,0.00,'2026-11-26 13:55:28.695'),(298,30.00,0.00,'2026-11-26 13:55:28.706'),(299,30.00,0.00,'2026-11-26 13:55:28.718'),(300,30.00,0.00,'2026-11-26 13:55:28.731'),(301,30.00,0.00,'2026-11-26 13:55:28.744'),(302,30.00,0.00,'2026-11-26 13:55:28.758'),(303,30.00,0.00,'2026-11-26 13:55:28.768'),(304,30.00,0.00,'2026-11-26 13:55:28.782'),(305,30.00,0.00,'2026-11-26 13:55:28.795'),(306,30.00,0.00,'2026-11-26 13:55:28.808'),(307,250.00,0.00,'2026-11-29 14:49:24.072'),(308,250.00,0.00,'2026-11-29 14:49:24.093'),(309,250.00,0.00,'2026-11-29 14:49:24.113'),(310,250.00,0.00,'2026-11-29 14:49:24.133'),(311,250.00,0.00,'2026-11-29 14:49:24.152'),(312,250.00,0.00,'2026-11-29 14:49:24.171'),(313,250.00,0.00,'2026-11-29 14:49:24.193'),(314,250.00,0.00,'2026-11-29 14:49:24.210');
/*!40000 ALTER TABLE `stock_balances` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_lots`
--

DROP TABLE IF EXISTS `stock_lots`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_lots` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `product_id` bigint NOT NULL,
  `warehouse_id` bigint NOT NULL,
  `lot_number` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `manufacture_date` date DEFAULT NULL,
  `expiry_date` date DEFAULT NULL,
  `status` enum('GOOD','DEFECTIVE','EXPIRED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'GOOD',
  `location_code` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `location_name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `stock_lots_product_id_warehouse_id_lot_number_key` (`product_id`,`warehouse_id`,`lot_number`),
  KEY `stock_lots_warehouse_id_status_expiry_date_idx` (`warehouse_id`,`status`,`expiry_date`),
  KEY `stock_lots_product_id_idx` (`product_id`),
  CONSTRAINT `stock_lots_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `stock_lots_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=315 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_lots`
--

LOCK TABLES `stock_lots` WRITE;
/*!40000 ALTER TABLE `stock_lots` DISABLE KEYS */;
INSERT INTO `stock_lots` VALUES (1,1,2,'311234','2028-10-31','2030-12-31','DEFECTIVE','1-12GEO','G-10KF1292'),(2,2,2,'311234','2028-10-31','2027-12-31','GOOD','1-11OAC','G-10KF1292-BEV-SMVL'),(3,3,2,'130126','2028-10-31','2030-12-31','DEFECTIVE','1-12GEO','G-10KF1292'),(4,4,2,'271025','2025-10-27','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(5,4,2,'010526','2026-01-01','2026-05-01','DEFECTIVE','1-12GEO','G-10KF1292'),(6,4,2,'210226','2026-02-21','2026-07-21','DEFECTIVE','1-12GEO','G-10KF1292'),(7,5,2,'230625','2025-06-23','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(8,6,2,'230625','2025-06-23','2027-06-23','DEFECTIVE','1-12GEO','G-10KF1292'),(9,6,2,'010726','2026-07-01','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(10,7,2,'150126','2026-01-15','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(11,8,2,'210126','2026-01-21','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(12,8,2,'230126','2026-01-23','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(13,8,2,'290126','2026-01-29','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(14,8,2,'310126','2026-01-31','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(15,8,2,'010226','2026-02-01','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(16,8,2,'200527','2026-01-01','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(17,8,2,'200530','2026-01-01','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(18,9,2,'221224','2024-12-22','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(19,10,2,'301225','2025-12-30','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(20,11,2,'051225','2025-12-05','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(21,11,2,'230625','2025-06-23','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(22,12,2,'251225','2025-12-25','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(23,12,2,'030226','2026-02-03','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(24,12,2,'010426','2026-04-01','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(25,13,2,'291225','2025-12-29','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(26,13,2,'260126','2026-01-26','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(27,14,2,'141225','2025-12-14','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(28,14,2,'151225','2025-12-15','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(29,14,2,'241225','2025-12-24','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(30,14,2,'251225','2025-12-25','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(31,15,2,'131225','2025-12-13','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(32,15,2,'281225','2025-12-28','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(33,15,2,'040226','2026-02-04','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(34,16,2,'160126','2026-01-16','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(35,17,2,'291225','2025-12-29','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(36,17,2,'030126','2026-01-03','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(37,17,2,'050126','2026-01-05','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(38,17,2,'060126','2026-01-06','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(39,17,2,'230625','2025-06-23','2027-06-23','DEFECTIVE','1-12GEO','G-10KF1292'),(40,18,2,'061225','2025-12-06','2026-05-06','DEFECTIVE','1-12GEO','G-10KF1292'),(41,19,2,'031225','2025-12-03','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(42,20,2,'020226','2026-02-02','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(45,23,2,'230126','2026-01-23','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(46,23,2,'030226','2026-02-03','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(47,23,2,'040226','2026-02-04','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(48,23,2,'070226','2026-02-07','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(49,24,2,'040226','2026-02-04','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(50,25,2,'120126','2026-01-12','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(51,25,2,'160126','2026-01-16','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(52,25,2,'240126','2026-01-24','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(53,26,2,'190126','2026-01-19','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(54,26,2,'250126','2026-01-25','2026-07-25','DEFECTIVE','1-12GEO','G-10KF1292'),(55,26,2,'020226','2026-02-02','2026-08-02','DEFECTIVE','1-12GEO','G-10KF1292'),(56,26,2,'030226','2026-02-03','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(57,27,2,'190126','2026-01-19','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(58,28,2,'080126','2026-01-08','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(59,28,2,'160126','2026-01-16','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(60,28,2,'310126','2026-01-31','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(61,29,2,'031225','2025-12-03','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(62,30,2,'200126','2026-01-20','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(63,31,2,'280126','2026-01-28','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(64,32,2,'050126','2026-01-05','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(65,32,2,'060126','2026-01-06','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(66,32,2,'080126','2026-01-08','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(67,33,2,'171225','2025-12-17','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(68,34,2,'131024','2024-10-13','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(69,35,2,'040226','2026-02-04','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(70,36,2,'271225','2025-12-27','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(77,43,2,'010526','2026-01-01','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(78,43,2,'050226','2026-02-05','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(79,43,2,'010530','2026-01-01','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(80,43,2,'010535','2026-01-01','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(81,44,2,'080126','2026-01-08','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(82,44,2,'090226','2026-02-09','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(83,45,2,'050226','2026-02-05','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(84,46,2,'100126','2026-01-10','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(85,47,2,'160126','2026-01-16','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(86,48,2,'100126','2026-01-10','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(90,52,2,'100126','2026-01-10','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(91,53,2,'291025','2025-10-29','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(92,53,2,'251225','2025-12-25','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(93,54,2,'301025','2025-10-30','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(94,55,2,'291025','2025-10-29','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(95,56,2,'251225','2025-12-25','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(96,56,2,'220126','2026-01-22','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(98,58,2,'150126','2026-01-15','2026-07-15','DEFECTIVE','1-12GEO','G-10KF1292'),(99,59,2,'181225','2025-12-18','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(100,59,2,'020126','2026-01-02','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(101,60,2,'020126','2026-01-02','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(102,61,2,'090226','2026-02-09','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(103,61,2,'100226','2026-02-10','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(104,61,2,'1-230126','2026-01-23','2027-12-31','GOOD','1-5AFHE6X','G-SM-FM-10KF1304.02'),(105,61,2,'230126','2026-01-23','2027-12-31','GOOD','1-5AFHE6X','G-SM-FM-10KF1304.02'),(106,62,2,'230126','2026-01-23','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(107,63,2,'070226','2026-02-07','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(108,64,2,'030226','2026-02-03','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(109,65,2,'160126','2026-01-16','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(110,65,2,'220126','2026-01-22','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(111,66,2,'020226','2026-02-02','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(112,67,2,'200126','2026-01-20','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(113,68,2,'070226','2026-02-07','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(114,69,2,'250126','2026-01-25','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(115,70,2,'240126','2026-01-24','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(116,70,2,'030226','2026-02-03','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(117,71,2,'240126','2026-01-24','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(118,72,2,'010226','2026-02-01','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(119,72,2,'110226','2026-02-11','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(120,73,2,'070226','2026-02-07','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(121,74,2,'100226','2026-02-10','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(122,75,2,'110226','2026-02-11','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(123,76,2,'090226','2026-02-09','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(124,77,2,'300126','2026-01-30','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(125,77,2,'010426','2026-04-01','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(126,78,2,'080226','2026-02-08','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(127,78,2,'090226','2026-02-09','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(128,79,2,'190126','2026-01-19','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(129,80,2,'150126','2026-01-15','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(130,80,2,'180126','2026-01-18','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(131,81,2,'090226','2026-02-09','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(132,82,2,'040226','2026-02-04','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(133,82,2,'230126','2026-10-23','2027-01-17','DEFECTIVE','1-12GEO','G-10KF1292'),(134,83,2,'291225','2025-12-29','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(135,84,2,'130126','2026-01-13','2026-05-13','DEFECTIVE','1-12GEO','G-10KF1292'),(136,85,2,'250126','2026-01-25','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(137,85,2,'030226','2026-02-03','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(138,85,2,'080226','2026-02-08','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(139,85,2,'230126','2026-10-23','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(140,86,2,'250726','2026-07-25','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(141,87,2,'190126','2026-01-19','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(142,88,2,'191225','2025-12-19','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(143,89,2,'250126','2026-01-25','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(144,89,2,'290126','2026-01-29','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(145,90,2,'280126','2026-01-28','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(146,91,2,'030226','2026-02-03','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(147,92,2,'101225','2025-12-10','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(148,93,2,'190126','2026-01-19','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(149,94,2,'161125','2026-02-15','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(150,95,2,'230126','2026-01-23','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(151,96,2,'1234','2026-01-01','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(152,97,2,'290126','2026-01-29','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(153,98,2,'290126','2026-01-29','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(154,99,2,'050126','2026-01-05','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(155,99,2,'160126','2026-01-16','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(156,100,2,'261225','2025-12-26','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(157,101,2,'281225','2025-12-28','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(158,102,2,'050226','2026-02-05','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(159,103,2,'240126','2026-01-24','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(160,104,2,'090226','2026-02-09','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(161,104,2,'120226','2026-02-12','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(162,104,2,'130226','2026-02-13','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(163,104,2,'140226','2026-02-14','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(164,105,2,'030226','2026-02-03','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(165,106,2,'060226','2026-02-06','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(166,107,2,'040226','2026-02-04','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(167,108,2,'230226','2026-02-23','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(168,109,2,'040226','2026-02-04','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(169,110,2,'090126','2026-01-09','2027-12-31','GOOD','1-12GEO','G-10KF1292'),(172,113,1,'LOT20261001','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(173,114,1,'LOT20261002','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(174,115,1,'LOT20261003','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(175,116,1,'LOT20260501','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(176,117,1,'LOT20260502','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(177,118,1,'LOT20260101','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(178,119,1,'LOT20260102','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(179,120,1,'LOT20260350','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(180,121,1,'LOT20260351','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(181,122,1,'LOT20260360','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(182,123,1,'LOT20260370','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(183,124,1,'LOT20260380','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(184,125,1,'LOT20260950','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(185,126,1,'LOT20260960','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(186,127,1,'LOT20260970','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(187,128,1,'LOT20260980','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(188,129,1,'LOT20260990','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(189,130,1,'LOT20260010','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(190,131,1,'LOT20260020','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(191,132,1,'LOT20260030','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(192,133,1,'LOT20260040','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(193,134,1,'LOT20260010','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(194,135,1,'LOT20260020','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(195,136,1,'LOT20260010','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(196,137,1,'LOT20260020','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(197,138,1,'LOT20260050','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(198,139,1,'LOT20260095','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(199,140,1,'LOT20260102','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(200,141,1,'LOT20260105','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(201,142,1,'LOT20260120','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(202,143,1,'LOT20260135','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(203,144,1,'LOT20260010','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(204,145,1,'LOT20260020','2026-08-01','2027-12-31','GOOD','KHO-TEST-A1','Dãy A Kệ 01'),(205,68,1,'LOT-02XX00200-20261125','2026-11-25','2027-11-25','GOOD','KHO-A1',NULL),(206,139,1,'LOT-00CF00095-20261125','2026-11-25','2027-11-25','GOOD','KHO-A1',NULL),(207,1,1,'LOT-OUT-2026',NULL,NULL,'GOOD','DEFAULT','Kho xuất bán'),(208,5,1,'LOT-OUT-2026',NULL,NULL,'GOOD','DEFAULT','Kho xuất bán'),(209,2,1,'LOT-OUT-2026',NULL,NULL,'GOOD','DEFAULT','Kho xuất bán'),(210,4,1,'LOT-OUT-2026',NULL,NULL,'GOOD','DEFAULT','Kho xuất bán'),(211,3,1,'LOT-OUT-2026',NULL,NULL,'GOOD','DEFAULT','Kho xuất bán'),(214,1,1,'LOT-00CF00080-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(215,3,1,'LOT-01PH00075-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(216,4,1,'LOT-02KK00313-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(217,6,1,'LOT-02KK00314-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(218,7,1,'LOT-02KK00321-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(219,8,1,'LOT-02KK00360-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(220,10,1,'LOT-02KK00420-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(221,12,1,'LOT-02KK00439-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(222,13,1,'LOT-02KK00440-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(223,14,1,'LOT-02KK00460-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(224,15,1,'LOT-02KK00463-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(225,16,1,'LOT-02KK00465-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(226,17,1,'LOT-02KK00476-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(227,18,1,'LOT-02KK00481-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(228,19,1,'LOT-02KK00483-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(229,20,1,'LOT-02KK00485-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(230,23,1,'LOT-02OM00338-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(231,24,1,'LOT-02OM00447-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(232,25,1,'LOT-02OM00618-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(233,26,1,'LOT-02OM00770-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(234,27,1,'LOT-02OM00770Z-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(235,28,1,'LOT-02OM00771-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(236,29,1,'LOT-02OM00772-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(237,30,1,'LOT-02OM00773-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(238,31,1,'LOT-02OM00774-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(239,32,1,'LOT-02OM00775-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(240,33,1,'LOT-02OM00778-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(241,34,1,'LOT-02OM00781-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(242,35,1,'LOT-02OM00785-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(243,36,1,'LOT-02OM00809-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(244,43,1,'LOT-02OM00857-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(245,44,1,'LOT-02OM00858-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(246,45,1,'LOT-02OM00859-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(247,46,1,'LOT-02OM00860-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(248,47,1,'LOT-02OM00861-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(249,48,1,'LOT-02OM00862-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(250,52,1,'LOT-02OM00897-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(251,53,1,'LOT-02OM00898-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(252,54,1,'LOT-02OM00899-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(253,55,1,'LOT-02OM00904-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(254,56,1,'LOT-02OM00905-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(255,58,1,'LOT-02OM00940-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(256,59,1,'LOT-02OM00941-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(257,60,1,'LOT-02OM00941Z-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(258,61,1,'LOT-02XX00090-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(259,62,1,'LOT-02XX00116-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(260,63,1,'LOT-02XX00132-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(261,64,1,'LOT-02XX00150-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(262,65,1,'LOT-02XX00167-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(263,66,1,'LOT-02XX00168-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(264,67,1,'LOT-02XX00194-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(265,69,1,'LOT-02XX00203-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(266,70,1,'LOT-02XX00205-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(267,71,1,'LOT-02XX00215-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(268,72,1,'LOT-02XX00223-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(269,73,1,'LOT-02XX00225-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(270,74,1,'LOT-02XX00226-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(271,75,1,'LOT-02XX00227-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(272,76,1,'LOT-02XX00229-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(273,77,1,'LOT-02XX00238-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(274,78,1,'LOT-02XX00244-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(275,79,1,'LOT-02XX00252-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(276,80,1,'LOT-02XX00253-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(277,81,1,'LOT-02XX00267-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(278,82,1,'LOT-02XX00275-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(279,83,1,'LOT-02XX00281-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(280,84,1,'LOT-02XX00282-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(281,85,1,'LOT-02XX00287-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(282,86,1,'LOT-02XX00312-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(283,87,1,'LOT-03CA00015-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(284,88,1,'LOT-03GV00048-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(285,89,1,'LOT-03HG00134-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(286,90,1,'LOT-03HG00156-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(287,91,1,'LOT-03HG00191-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(288,92,1,'LOT-03MR00009-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(289,93,1,'LOT-03MR00011-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(290,94,1,'LOT-03MR00024-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(291,95,1,'LOT-03MR00034-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(292,96,1,'LOT-03NM00521-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(293,97,1,'LOT-03NM00523-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(294,98,1,'LOT-03NM00601-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(295,99,1,'LOT-03NM00684-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(296,100,1,'LOT-03NM00692-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(297,101,1,'LOT-03NM00731-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(298,102,1,'LOT-03NM00734-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(299,103,1,'LOT-03NM00786-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(300,104,1,'LOT-03NM00790-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(301,105,1,'LOT-03NM00816-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(302,106,1,'LOT-03NM00870-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(303,107,1,'LOT-03NM00881-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(304,108,1,'LOT-03NM00882-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(305,109,1,'LOT-03NM00883-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(306,110,1,'LOT-03NM00912-20261126','2026-11-26','2027-11-26','GOOD','KHO-A1',NULL),(307,1,2,'LOT-MB-01','2026-08-01','2027-08-01','GOOD','KHO-A1',NULL),(308,3,2,'LOT-MB-02','2026-08-01','2027-08-01','GOOD','KHO-A1',NULL),(309,4,2,'LOT-MB-03','2026-08-01','2027-08-01','GOOD','KHO-A1',NULL),(310,6,2,'LOT-MB-04','2026-08-01','2027-08-01','GOOD','KHO-A1',NULL),(311,1,8,'LOT-MT-01','2026-08-01','2027-08-01','GOOD','KHO-A1',NULL),(312,3,8,'LOT-MT-02','2026-08-01','2027-08-01','GOOD','KHO-A1',NULL),(313,4,8,'LOT-MT-03','2026-08-01','2027-08-01','GOOD','KHO-A1',NULL),(314,6,8,'LOT-MT-04','2026-08-01','2027-08-01','GOOD','KHO-A1',NULL);
/*!40000 ALTER TABLE `stock_lots` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_transfer_items`
--

DROP TABLE IF EXISTS `stock_transfer_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_transfer_items` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `transfer_id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  `quantity` decimal(14,2) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `stock_transfer_items_transfer_id_fkey` (`transfer_id`),
  KEY `stock_transfer_items_product_id_fkey` (`product_id`),
  CONSTRAINT `stock_transfer_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `stock_transfer_items_transfer_id_fkey` FOREIGN KEY (`transfer_id`) REFERENCES `stock_transfers` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_transfer_items`
--

LOCK TABLES `stock_transfer_items` WRITE;
/*!40000 ALTER TABLE `stock_transfer_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_transfer_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_transfers`
--

DROP TABLE IF EXISTS `stock_transfers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_transfers` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `transfer_code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `transfer_type` enum('VANSALE_TRANSFER','INTERNAL_LOCATION','INTERNAL_WAREHOUSE','EXTERNAL_NPP') COLLATE utf8mb4_unicode_ci NOT NULL,
  `from_distributor_id` bigint NOT NULL,
  `to_distributor_id` bigint NOT NULL,
  `from_warehouse_id` bigint NOT NULL,
  `to_warehouse_id` bigint NOT NULL,
  `status` enum('DRAFT','WAITING_APPROVAL','APPROVED','COMPLETED','REJECTED','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DRAFT',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `stock_transfers_transfer_code_key` (`transfer_code`),
  KEY `stock_transfers_from_distributor_id_status_idx` (`from_distributor_id`,`status`),
  KEY `stock_transfers_to_distributor_id_fkey` (`to_distributor_id`),
  KEY `stock_transfers_from_warehouse_id_fkey` (`from_warehouse_id`),
  KEY `stock_transfers_to_warehouse_id_fkey` (`to_warehouse_id`),
  CONSTRAINT `stock_transfers_from_distributor_id_fkey` FOREIGN KEY (`from_distributor_id`) REFERENCES `distributors` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `stock_transfers_from_warehouse_id_fkey` FOREIGN KEY (`from_warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `stock_transfers_to_distributor_id_fkey` FOREIGN KEY (`to_distributor_id`) REFERENCES `distributors` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `stock_transfers_to_warehouse_id_fkey` FOREIGN KEY (`to_warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_transfers`
--

LOCK TABLES `stock_transfers` WRITE;
/*!40000 ALTER TABLE `stock_transfers` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_transfers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `suppliers`
--

DROP TABLE IF EXISTS `suppliers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `suppliers` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `code` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `address` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  UNIQUE KEY `suppliers_code_key` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `suppliers`
--

LOCK TABLES `suppliers` WRITE;
/*!40000 ALTER TABLE `suppliers` DISABLE KEYS */;
INSERT INTO `suppliers` VALUES (1,'NCC-THP','Công ty Cổ phần Tập đoàn Tân Hiệp Phát','219 Đại lộ Bình Dương, Thuận An, Bình Dương','02743755999',1),(2,'NCC-VINAMILK','Công ty Cổ phần Sữa Việt Nam (Vinamilk)','10 Tân Trào, Tân Phú, Quận 7, TP. HCM','02854155555',1),(3,'NCC-MASAN','Công ty Cổ phần Hàng tiêu dùng Masan','Tầng 12, MPlaza Saigon, 39 Lê Duẩn, Quận 1, TP. HCM','02862563862',1),(4,'NCC-UNILEVER','Công ty TNHH Quốc tế Unilever Việt Nam','A2-3, KCN Tây Bắc Củ Chi, TP. HCM','02838236655',1);
/*!40000 ALTER TABLE `suppliers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `distributor_id` bigint DEFAULT NULL,
  `role_id` bigint NOT NULL,
  `username` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `full_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `phone` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` tinyint(1) NOT NULL DEFAULT '1',
  `refresh_token_hash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_username_key` (`username`),
  KEY `users_distributor_id_fkey` (`distributor_id`),
  KEY `users_role_id_fkey` (`role_id`),
  CONSTRAINT `users_distributor_id_fkey` FOREIGN KEY (`distributor_id`) REFERENCES `distributors` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `users_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=23 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,NULL,1,'admin@example.com','$2b$10$wStEL4sJFnfMVCTYZTIMGucjnNlXPyRYYUKwP8viogfg8VYejUrr2','Nguyễn Phước Admin',NULL,NULL,1,'$2b$10$u1ml5FJFRzJu4/5RXvySPuShhBokw9t8RZC2T3YOdkP11XLysKwMK','2026-11-25 19:58:02.263','2026-12-03 05:06:48.161'),(2,1,2,'NVBH001','$2b$10$wStEL4sJFnfMVCTYZTIMGucjnNlXPyRYYUKwP8viogfg8VYejUrr2','Nguyễn Văn An','0908111222','an.nguyen@dms.vn',1,'$2b$10$46EwyM/ufH2f3X9fvI0cm.qTFHnyq/7UmYCzXEzzA.vJVnBUJR6rC','2026-11-25 19:58:02.274','2026-11-26 12:55:55.117'),(3,1,2,'NVBH002','$2b$10$wStEL4sJFnfMVCTYZTIMGucjnNlXPyRYYUKwP8viogfg8VYejUrr2','Trần Thị Mai','0908333444','mai.tran@dms.vn',1,NULL,'2026-11-25 19:58:02.282','2026-11-25 19:58:02.282'),(4,1,2,'NVBH003','$2b$10$wStEL4sJFnfMVCTYZTIMGucjnNlXPyRYYUKwP8viogfg8VYejUrr2','Lê Hoàng Phúc','0908555666','phuc.le@dms.vn',1,NULL,'2026-11-25 19:58:02.289','2026-11-25 19:58:02.289'),(5,1,3,'NVGH001','$2b$10$wStEL4sJFnfMVCTYZTIMGucjnNlXPyRYYUKwP8viogfg8VYejUrr2','Phạm Văn Tài (Tài xế xe 1)','0912111222',NULL,1,'$2b$10$f6N0GCWMTN6PZXe.CHMYhOs6zq9DH6UpE./vf2UwQuC/wsFys1.d6','2026-11-25 19:58:02.296','2026-12-01 15:07:59.428'),(6,1,3,'NVGH002','$2b$10$wStEL4sJFnfMVCTYZTIMGucjnNlXPyRYYUKwP8viogfg8VYejUrr2','Đỗ Quốc Bảo (Tài xế xe 2)','0912333444',NULL,1,NULL,'2026-11-25 19:58:02.302','2026-11-25 19:58:02.302'),(7,1,5,'KETOAN001','$2b$10$2Eedaq8uT/9ODwamNYlCs.3hjch9Qt7qOrV.BvqikYlm/mo.UdJLC','Trần Minh Kế Toán','0909111333','ketoan@dms.vn',1,'$2b$10$2ePh.eoCJ6J30peFaFGONOuquy.ZnbSYitEoJRjwb4jOf.wA26WBq','2026-11-26 12:52:37.854','2026-12-03 05:10:46.359'),(8,1,4,'THUKHO001','$2b$10$2Eedaq8uT/9ODwamNYlCs.3hjch9Qt7qOrV.BvqikYlm/mo.UdJLC','Lê Hoàng Thủ Kho','0909222444','thukho@dms.vn',1,'$2b$10$kX75I53CsZDTgk2qGMddwOEsSM1T/atYwZYiMZSWZbTggayHXlCM.','2026-11-26 12:52:37.862','2026-12-03 04:37:56.346'),(18,2,5,'kt_kf1292','$2b$10$JT/3NHdZC2T91tVhcs/ch.a4JZUKX7ymvDGWqMCd5EHhPyVsWoo8q','Lê Thị Thu Hà (KT Miền Bắc)','0912333444','kt_kf1292@dms.vn',1,NULL,'2026-11-29 14:49:02.717','2026-11-29 14:53:49.200'),(19,2,2,'nvbh_kf1292','$2b$10$JT/3NHdZC2T91tVhcs/ch.a4JZUKX7ymvDGWqMCd5EHhPyVsWoo8q','Phạm Quốc Tuấn (NVBH Bắc)','0912333555','nvbh_kf1292@dms.vn',1,NULL,'2026-11-29 14:49:02.997','2026-11-29 14:53:49.213'),(20,8,5,'kt_hoanglong','$2b$10$JT/3NHdZC2T91tVhcs/ch.a4JZUKX7ymvDGWqMCd5EHhPyVsWoo8q','Trần Minh Quang (KT Đà Nẵng)','0905666777','kt_hoanglong@dms.vn',1,NULL,'2026-11-29 14:49:03.222','2026-11-29 14:53:49.221'),(21,8,2,'nvbh_hoanglong','$2b$10$JT/3NHdZC2T91tVhcs/ch.a4JZUKX7ymvDGWqMCd5EHhPyVsWoo8q','Võ Thị Lan (NVBH Trung)','0905666888','nvbh_hoanglong@dms.vn',1,NULL,'2026-11-29 14:49:03.384','2026-11-29 14:53:49.231'),(22,8,4,'thukho_hoanglong','$2b$10$JT/3NHdZC2T91tVhcs/ch.a4JZUKX7ymvDGWqMCd5EHhPyVsWoo8q','Đặng Văn Hùng (Thủ kho ĐN)','0905666999','thukho_hoanglong@dms.vn',1,NULL,'2026-11-29 14:49:03.448','2026-11-29 14:53:49.243');
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `warehouses`
--

DROP TABLE IF EXISTS `warehouses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `warehouses` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `distributor_id` bigint NOT NULL,
  `code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` enum('SALES','HOLDING','VANSALE','DELIVERY') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'SALES',
  `category` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` tinyint(1) NOT NULL DEFAULT '1',
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `warehouses_distributor_id_code_key` (`distributor_id`,`code`),
  CONSTRAINT `warehouses_distributor_id_fkey` FOREIGN KEY (`distributor_id`) REFERENCES `distributors` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `warehouses`
--

LOCK TABLES `warehouses` WRITE;
/*!40000 ALTER TABLE `warehouses` DISABLE KEYS */;
INSERT INTO `warehouses` VALUES (1,1,'KHO-TEST','Kho NPP Test','SALES',NULL,1,10.8027100,106.6645200),(2,2,'G-10KF1292','Kho NPP mặc định','SALES',NULL,1,NULL,NULL),(8,8,'KHO-NPP-DN-01','Kho Chính Đà Nẵng','SALES','Hàng tiêu dùng',1,NULL,NULL);
/*!40000 ALTER TABLE `warehouses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping events for database 'dms_npp'
--

--
-- Dumping routines for database 'dms_npp'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-03 12:21:09

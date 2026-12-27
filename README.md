# SmartHub

## 1. Giới thiệu chung

SmartHub là hệ thống quản lý chuỗi bán lẻ sản phẩm công nghệ sử dụng kiến trúc Microservices và hệ thống đa tác tử. Web hỗ trợ quản lý cửa hàng, kho và bảo hành. Khách hàng có thể mua sắm và dùng trợ lý AI trên web hoặc mobile.

## 2. Thiết lập phần mềm

Cài Docker Desktop và Node.js 22.x từ phiên bản 22.13.0. Chạy các lệnh sau tại thư mục gốc.

**Nhập cơ sở dữ liệu**

```powershell
docker compose up -d postgresdb mongodb mongodb_cartservice mongodb_ai_service
```

- Nhập bản sao lưu PostgreSQL vào `localhost:5432` theo từng database `user_service`, `customer_service`, `branch_service`, `inventory_service`, `order_service`, `promotion_service`, `payment_service` và `warranty_service`. Dùng `psql` cho tệp SQL hoặc `pg_restore` cho bản sao lưu định dạng custom. [Hướng dẫn PostgreSQL](https://www.postgresql.org/docs/16/backup-dump.html)
- Dùng `mongorestore` để nhập `product_service` vào cổng `27017`. Nếu có bản sao lưu giỏ hàng hoặc hội thoại, nhập `cart_service` vào `27018` và `multi_agent_service` vào `27019`. [Hướng dẫn MongoDB](https://www.mongodb.com/docs/database-tools/mongorestore/)

**Cấu hình môi trường**

Đặt 11 tệp `.env` backend theo mẫu `backend/<tên-dịch-vụ>/.env` cho `user-service`, `customer-service`, `product-service`, `cart-service`, `branch-service`, `inventory-service`, `order-service`, `promotion-service`, `payment-service`, `warranty-service` và `ai-service-multi-agent`. Kiểm tra cấu hình kết nối trong [docker-compose.yml](docker-compose.yml) và dùng cùng `JWT_ACCESS_SECRET` ở bên cấp token và bên xác thực.

Trong `mobile/.env.local`, đặt `EXPO_PUBLIC_API_HOST` là `http://<IP-LAN-của-máy-chạy-Nginx>` khi dùng điện thoại thật, hoặc `http://10.0.2.2` khi dùng Android Emulator.

**Cài package**

```powershell
npm --prefix frontend ci
npm --prefix mobile ci
```

## 3. Thiết lập AI Agent

1. Lấy **Authtoken** và HTTPS dev domain trên dashboard ngrok. Endpoint chuyển tiếp đến Ollama trên máy GPU, mặc định ở cổng `11434`. [Hướng dẫn ngrok](https://ngrok.com/docs/gateway/domains/index) · [Hướng dẫn Ollama](https://docs.ollama.com/faq#how-can-i-use-ollama-with-ngrok)
2. Chạy **một trong hai tệp** trong thư mục setup GPU đi kèm đồ án và nhập Authtoken khi cấu hình ngrok. Giữ phiên GPU và tunnel chạy trong lúc sử dụng AI.
3. Điền URL HTTPS và tên model vào `backend/ai-service-multi-agent/.env`. Dùng `/api/tags` trên URL ngrok để kiểm tra tên model. [API Ollama](https://docs.ollama.com/api/tags)

```dotenv
OLLAMA_BASE_URL=https://your-dev-domain.ngrok-free.dev
AGENT_MODEL=qwen3.5:4b
```

## 4. Chạy dự án

Chạy mỗi nhóm lệnh trong một terminal tại thư mục gốc.

| Thành phần | Lệnh | Cách mở |
| --- | --- | --- |
| Backend, Nginx và AI Agent | `docker compose up -d --build` | API tại `http://localhost` |
| Web | `npm --prefix frontend run dev` | `http://localhost:3000` |
| Mobile | `npm --prefix mobile start` | Nhấn `a` để mở Android Emulator hoặc quét mã QR bằng thiết bị tương thích |

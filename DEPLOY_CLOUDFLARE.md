# Hướng dẫn xuất bản trang web lên Cloudflare Workers

Dự án đã được cấu hình sẵn file `wrangler.jsonc` và `worker.ts` để chạy trọn gói giao diện web + API tạo ảnh trực tiếp trên **Cloudflare Workers** (có gắn sẵn `Workers AI` binding nên không cần nhập lại `CLOUDFLARE_ACCOUNT_ID` hay `CLOUDFLARE_API_TOKEN` khi đã deploy lên Cloudflare).

---

## Cách 1: Xuất bản trực tiếp trên trình duyệt qua GitHub (Dễ nhất, không cần gõ lệnh)

1. Từ AI Studio, nhấn **Export / Push to GitHub** để đưa mã nguồn lên kho GitHub của bạn.
2. Đăng nhập [Cloudflare Dashboard](https://dash.cloudflare.com) -> chọn **Workers & Pages** -> **Create** -> **Workers** -> **Import a repository**.
3. Chọn kho GitHub vừa tạo và giữ các lệnh sau:
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
4. Trong mục **Variables and Secrets** của Worker (có thể thêm ngay lúc tạo hoặc sau khi deploy tại **Settings > Variables and Secrets**), thêm 1 biến bí mật dạng **Secret**:
   - Tên biến: `GEMINI_API_KEY`
   - Giá trị: khóa Gemini API của bạn (lấy miễn phí tại [aistudio.google.com/apikey](https://aistudio.google.com/apikey))
5. Nhấn **Save and Deploy**. Sau khoảng 1–2 phút, Cloudflare sẽ cấp đường link dạng `https://cam-hoa-gia-thong-minh.<tên-của-bạn>.workers.dev` để bạn mở ngay trên điện thoại và chia sẻ cho người quen!

---

## Cách 2: Xuất bản từ máy tính bằng 3 lệnh

1. Tải mã nguồn về máy và cài thư viện:
   ```bash
   npm install
   ```
2. Đăng nhập Cloudflare và thêm khóa Gemini (chỉ cần làm 1 lần):
   ```bash
   npx wrangler login
   npx wrangler secret put GEMINI_API_KEY
   ```
3. Build và xuất bản:
   ```bash
   npm run deploy:cloudflare
   ```

---

## Lưu ý nhỏ về bảo mật & hạn mức
- Tuyệt đối không dán `GEMINI_API_KEY` vào file `wrangler.jsonc` hoặc đẩy lên GitHub — chỉ nhập trong mục **Secrets** của Cloudflare.
- Khi đã chạy trên Cloudflare Workers, Workers AI dùng trực tiếp binding `AI` nội bộ nên tự kết nối với tài khoản Cloudflare của bạn (miễn phí 10.000 neuron mỗi ngày, tự làm mới lúc 07:00 sáng giờ Việt Nam).

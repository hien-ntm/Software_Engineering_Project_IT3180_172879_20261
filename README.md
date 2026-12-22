# MiniNotion v3

Ứng dụng học tập trên máy cá nhân, dành cho một người, một tab. Không cần đăng nhập. Máy chủ chỉ lắng nghe trên 127.0.0.1.

## Chạy trên Windows

Dùng Node.js 22 x64 có npm. Trên máy hiện tại, các tệp .bat ưu tiên bản Node 22 trong ổ E. Nếu chuyển máy, cài Node 22, bỏ thư mục node_modules cũ khi sao chép và dùng npm.cmd ci để cài lại đúng phiên bản. Lần cài thư viện cần mạng.

- Bấm đúp **start.bat** để mở thư viện cá nhân ở http://127.0.0.1:5174.
- Bấm đúp **demo.bat** để mở bộ mẫu riêng tại http://127.0.0.1:5175. Mẫu được tạo khi kho demo trống. Ngày của các công việc mẫu tính từ lần tạo đó. Mọi thay đổi demo được giữ lại.
- Nếu máy chủ đang chạy, mở lại URL trực tiếp. Đợi trạng thái Đã lưu trước khi đóng tab rồi dùng Ctrl+C trong cửa sổ máy chủ để dừng.
- Tránh sửa cùng một kho trong nhiều tab. Khi có xung đột, giữ tab báo lỗi để sao chép nội dung chưa lưu trước khi tải lại.

## Bắt đầu nhanh

- Chọn **Học phần → Thêm học phần**, nhập tên và nhấn Enter. Học kỳ không bắt buộc. Có thể tạo học kỳ từ danh sách chọn.
- Trong mục **Tài liệu**, bấm **Tải tài liệu**, kéo thả một hoặc nhiều tệp, hoặc dán URL bằng Ctrl+V. Nhấn tên tệp để học. Thẻ **Ghi chú** gom cả ghi chú độc lập trong môn và ghi chú của tài liệu.
- PDF cuộn liên tục bên trái, khung ghi chú bên phải cuộn độc lập. Dùng Ctrl + lăn chuột trên PDF để thu phóng. Gõ trực tiếp vào khung trống để lưu ghi chú đầu tiên. Ghim trang chèn liên kết tại con trỏ. Bấm liên kết để quay lại. Ghim cũ vẫn có ở chân ghi chú.
- Kéo thanh chia, bấm nút Bố cục cạnh timer để đổi bên, xem một khung hoặc chuyển sang tệp khác trong môn. Dấu ba chấm ở đầu màn hình mở trạng thái học và tải tệp. Dấu ba chấm trên thanh định dạng mở công cụ nâng cao, thẻ và lịch sử.
- Bấm mặt trăng hoặc mặt trời để chuyển sáng/tối. Tài liệu PDF luôn giữ màu gốc.
- Dùng **＋ Thêm học phần** dưới danh sách môn bên trái để mở nhanh hộp thoại tạo môn.
- Bôi đen chữ trong PDF rồi bấm **Trích dẫn**. Đoạn văn kèm liên kết về trang bắt đầu được chèn vào ghi chú hiện tại.
- Với công thức, sơ đồ hay trang scan, bấm **Chụp vùng** trên thanh PDF rồi kéo một hình chữ nhật trong một trang. Ảnh PNG và nguồn được chèn cùng nhau. Nhấn Esc để hủy trước khi thả chuột. Tăng zoom trước khi chụp để có nhiều chi tiết hơn.
- Vào **Kế hoạch** để chuyển giữa công việc, lịch tháng, lịch tuần và thời khóa biểu. Xem thống kê từ Trang chủ.
- Dùng Ctrl+K để tìm dữ liệu cũ. Mục **Tài liệu và ghi chú độc lập** nằm cuối trang Học phần.

## Dùng thử trong buổi bảo vệ

1. Trong bản demo, mở Mô hình thực thể – liên kết. Lật sang trang 3, ghim trang vào ghi chú, rồi bấm Tr. 2.
2. Tạo ghi chú thứ hai, gõ tiếng Việt và dùng Ctrl+B, Ctrl+I, Ctrl+U, Ctrl+Z. Gõ ## rồi dấu cách cho tiêu đề hoặc **chữ** để in đậm. Dùng nút checklist, chọn ảnh PNG/JPEG/GIF/WebP hoặc dán ảnh từ clipboard.
3. Đợi Đã lưu, tải lại trang và kiểm tra nội dung. Thử Ctrl+K với từ khóa không dấu.
4. Chọn Đã học trong menu tài liệu và kiểm tra Tiến độ trong môn. Đánh dấu một việc đến hạn hôm nay và xem Trang chủ. Mục Tham khảo không tính vào tiến độ.
5. Tạo lịch thi trong Kế hoạch → Lịch tháng, giờ học lặp hằng tuần trong Thời khóa biểu. Thử thêm một buổi trùng giờ.
6. Mở đồng hồ góc phải, chọn Đếm ngược 10 giây và môn học. Xem phiên vừa xong trong Thống kê. Chế độ Pomodoro cho phép bắt đầu nghỉ 5 phút sau 25 phút học.

## Lưu dữ liệu

Tắt máy chủ trước khi sao lưu cả thư mục data (thật) hoặc demo-data (mẫu). Mỗi kho gồm SQLite, tài liệu và ảnh. Không dùng riêng tệp SQLite để chuyển máy. Tệp tải lên tối đa 150 MB mỗi tệp. Các liên kết web vẫn cần mạng và quyền xem. PDF có mật khẩu hoặc URL bị chặn truy cập có thể cần tải về, mở khóa hợp lệ và thêm bản PDF cục bộ. DOCX và PPTX được lưu để tải xuống mở ngoài. Thùng rác ẩn dữ liệu và không tự giải phóng dung lượng. Lịch sử ghi chú giữ tối đa 15 bản nội dung cũ.

## Phát triển và kiểm thử

- npm.cmd run dev chạy Vite cùng API trên cổng 5174. Dừng bản thường trước khi chạy dev.
- npm.cmd run build kiểm tra TypeScript và tạo dist. Chạy lại sau khi sửa mã nguồn.
- npm.cmd test sử dụng bản build hiện tại, Chrome cài trên máy và một kho tạm trong thư mục tạm hệ điều hành. Bài thử cố ý ngắt kết nối trình duyệt để kiểm tra lưu lại. Có thể đặt CHROME_CHANNEL=msedge để dùng Edge.
- npm.cmd start chạy máy chủ với bản build hiện có.

# Brief thiết kế: MYCODER | Không gian ứng viên

## Sản phẩm và người dùng

MYCODER là nền tảng tuyển dụng IT bằng tiếng Việt. Ứng viên tìm và lưu việc, xem công ty, quản lý CV, ứng tuyển và theo dõi kết quả. Nhà tuyển dụng đăng tin, nhận hồ sơ và quảng bá việc làm. Quản trị viên vận hành hệ thống. Sản phẩm còn có ví và chatbot hỗ trợ tìm việc dùng RAG.

Phạm vi thiết kế lần này: **dashboard ứng viên trên desktop**. Không thiết kế lại trang chủ, chatbot, dashboard tuyển dụng hay admin. Thiết kế bộ thành phần sao cho hai vai trò quản lý có thể dùng lại sau này, nhưng không trộn nghiệp vụ vào màn ứng viên.

## Hướng giao diện

Thiết kế một không gian làm việc SaaS cho người đang tìm việc. Khi quay lại, họ cần biết: **đơn nào có cập nhật, CV nào đang dùng, bước tiếp theo là gì?** Lấy GPM Pay làm mẫu về mật độ, căn hàng, phân cấp chữ và điều hướng. Lấy ngữ cảnh tuyển dụng từ MYCODER; không đưa gói dịch vụ ngân hàng, biểu đồ doanh thu hay số liệu bán hàng của mẫu vào dashboard.

- Khung desktop đề xuất: 1440 × 900. Sidebar trái hiện rộng 232px, thu gọn còn 68px; nội dung chính co giãn theo. Logo MYCODER ở đầu, về trang chủ ở cuối. Header dành cho ví, đổi sáng/tối, thông báo và tài khoản.
- Font Inter hỗ trợ tiếng Việt. Menu 13.5px/500 ở cả hai trạng thái. Mục được chọn phân biệt bằng nền xanh nhạt và vạch chỉ báo, không tăng độ đậm. Nhãn nhóm 11px/600. Mốc đề xuất cho bản thiết kế: nội dung 13px/400, tiêu đề trang 18px/600.
- Giữ xanh MYCODER cho hành động chính. Dùng màu phụ khi có ý nghĩa: hổ phách cho chờ xử lý, xanh lá cho được nhận, đỏ cho lỗi hoặc từ chối. Trạng thái luôn có chữ, không chỉ có màu. Nền sáng trung tính, bề mặt trắng, viền mảnh, bo 6–8px.
- Dùng một họ icon nét đồng nhất. Ưu tiên danh sách có hàng thẳng, khoảng trắng và đường phân cách; tránh mỗi trường dữ liệu thành một thẻ, mỗi dòng thành một icon, gradient nhiều màu hoặc banner trang trí trong khu làm việc.

## Năm màn hình

| Màn hình | Câu hỏi cần trả lời | Cách trình bày đề xuất |
| --- | --- | --- |
| Tổng quan | Có gì thay đổi kể từ lần trước? | Một hàng chỉ số: tổng đơn, đang xử lý, đã được nhận, số dư ví. Bên dưới ưu tiên hoạt động gần đây; bên cạnh là tình trạng hồ sơ và lối vào quản lý CV. Không cần biểu đồ khi chỉ có số tổng. |
| CV đã tải lên | Tôi đang dùng bản nào? | Thư viện dạng danh sách: tên CV, nhãn mặc định, định dạng, ngày cập nhật. Một nút chính “Tải CV lên”; xem trước và xóa là thao tác của từng hàng. |
| Việc đã ứng tuyển | Hồ sơ của tôi đến bước nào? | Cho tìm theo vị trí/công ty và lọc trạng thái. Mỗi hàng ưu tiên tên việc, công ty, ngày nộp và trạng thái; thông tin dài nằm ở chi tiết. |
| Ví & nạp tiền | Tôi có bao nhiêu và lệnh nạp đã xong chưa? | Hiển thị số dư theo VND, ô nhập số tiền, thông tin QR khi có lệnh, trạng thái và lịch sử giao dịch. Không minh họa số dư bằng đơn vị point. |
| Thông báo | Việc gì cần tôi đọc? | Danh sách theo thời gian; hai bộ lọc Tất cả/Chưa đọc, có thao tác đánh dấu đã đọc. Phân biệt tin mới bằng dấu hiệu nhỏ, không tô màu cả danh sách. |

Không giả định đã có API gợi ý việc theo CV, điểm phù hợp hay lượt nhà tuyển dụng xem hồ sơ. Chatbot RAG là một chức năng riêng, không đồng nghĩa đã có danh sách việc cá nhân hóa. Dùng số liệu minh họa trong mockup, không trình bày chúng là số liệu thật.

## Bàn giao mong muốn

1. Một trang thành phần chung: phân cấp chữ, màu, sidebar mở/thu gọn, header, nút, bộ lọc, hàng dữ liệu, nhãn trạng thái, thông báo lỗi và trạng thái trống.
2. Năm màn desktop dùng cùng bộ thành phần. Vẽ **Tổng quan** với cả ứng viên mới chưa có CV/đơn và ứng viên đã có hoạt động. Không lấp khoảng trống bằng số liệu giả; người chưa có CV cần thao tác “Tải CV lên”.
3. Prototype một luồng thật: từ Tổng quan sang danh sách đơn, lọc “Đang xem xét”, rồi mở chi tiết việc. Có một bản tối và một khung hẹp để xác định quy tắc co giãn. Nội dung hiển thị bằng tiếng Việt; thử với tên công ty và tên CV dài.

## Tham chiếu

Ảnh chính: `C:\My Web Sites\gpm\browser-mcp-mirror\dashboard-full.jpg`. Cùng thư mục có `AI-CONTEXT.md`, `dashboard.html` và hai stylesheet trong `_next/static/chunks`. Đây là mẫu thị giác, không phải mã để chạy lại. Với công cụ thiết kế không đọc được ổ đĩa máy này, đính kèm ảnh mẫu và ảnh desktop hiện tại của MYCODER cùng brief.

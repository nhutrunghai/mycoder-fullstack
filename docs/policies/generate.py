from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import simpleSplit

out = Path(__file__).resolve().parents[2] / 'pdf'
out.mkdir(exist_ok=True)
for font, name in [('Arial', 'arial'), ('Bold', 'arialbd')]:
    pdfmetrics.registerFont(TTFont(font, f'C:/Windows/Fonts/{name}.ttf'))

documents = [
    ('01-quan-ly-cv', 'Quản lý CV', [
        ('Tải lên và chọn CV', [
            ('Một tài khoản được lưu bao nhiêu CV?', 'Mỗi tài khoản ứng viên được lưu tối đa 5 CV trên MYCODER. Giới hạn này tính theo số hồ sơ, không theo số công việc đã ứng tuyển. Chọn một CV làm mặc định không giải phóng chỗ trong danh sách.'),
            ('Cách thêm một bản CV mới', 'Đăng nhập, mở mục CV đã tải lên và chọn tệp từ thiết bị. Kiểm tra tên tệp trước khi xác nhận. Sau khi tải xong, mở bản xem trước để kiểm tra dấu tiếng Việt, số trang và thông tin liên hệ.'),
            ('Dùng nhiều CV cho các vị trí khác nhau', 'Bạn có thể giữ riêng CV theo vị trí hoặc ngôn ngữ. Ví dụ, CV Backend tiếng Việt và CV Backend tiếng Anh là hai hồ sơ. Khi ứng tuyển, hãy đối chiếu tên bản đã chọn với yêu cầu trong tin.'),
            ('Khi không thể thêm CV thứ sáu', 'Nếu đã đủ 5 CV, hãy lưu bản sao trên thiết bị rồi xóa một CV không còn sử dụng. Kiểm tra danh sách đã giảm xuống dưới 5 bản trước khi tải lại. Bỏ lưu việc làm hoặc rút đơn không làm giảm số CV.'),
        ]),
        ('CV mặc định và thao tác xóa', [
            ('Đặt hoặc đổi CV mặc định', 'Trong CV đã tải lên, chọn hồ sơ muốn ưu tiên và nhấn Đặt làm mặc định. Tại một thời điểm chỉ có một CV mặc định. Khi đổi sang bản khác, bản cũ vẫn nằm trong danh sách nhưng không còn là bản mặc định.'),
            ('Đổi mặc định sau khi nộp đơn', 'Việc đổi CV mặc định không thay thế thông tin hồ sơ trong đơn đã gửi. Hãy kiểm tra CV tại bước ứng tuyển. Không nên xóa bản đã dùng chỉ để thay nội dung một đơn đang được xem xét.'),
            ('Xóa CV mặc định thì sao?', 'Nếu xóa CV mặc định, MYCODER chọn CV đang hoạt động mới nhất còn lại làm mặc định. Nếu không còn CV hoạt động, tài khoản không có CV mặc định. Bạn cần có một CV hợp lệ để gửi đơn mới.'),
            ('Lưu ý trước khi xóa tệp', 'Xóa CV sẽ gỡ hồ sơ khỏi danh sách và có thể khiến liên kết tới tệp cũ không còn mở được. Kiểm tra các công việc đang dùng CV đó và giữ bản sao riêng. Xóa CV không phải là thao tác rút đơn ứng tuyển.'),
        ]),
    ]),
    ('02-ung-tuyen', 'Ứng tuyển và rút đơn', [
        ('Điều kiện gửi hồ sơ', [
            ('Tin nào còn nhận đơn?', 'Tin tuyển dụng phải đã được đăng, đang mở, còn hạn và được phép hiển thị. Một tin đã lưu từ trước vẫn có thể ngừng nhận hồ sơ. Người sở hữu công ty không được ứng tuyển vào tin của chính công ty mình.'),
            ('Hồ sơ cần chuẩn bị', 'Đăng nhập đúng tài khoản ứng viên và chọn một CV đang hoạt động thuộc tài khoản đó. Kiểm tra họ tên, email, số điện thoại và tệp CV. Nếu có thư giới thiệu, hãy viết đúng tên công ty và vị trí trước khi gửi.'),
            ('Có thể nộp hai CV cho cùng một tin không?', 'Không thể tạo thêm đơn cho cùng một tin khi đơn trước chưa được rút. Quy tắc này cũng áp dụng nếu đơn đã bị từ chối. Đơn bị từ chối và đơn do ứng viên chủ động rút là hai trạng thái khác nhau.'),
            ('Kiểm tra sau khi gửi', 'Mở Việc đã ứng tuyển và đối chiếu tên công ty, vị trí, ngày gửi và trạng thái. Nếu mạng bị gián đoạn lúc xác nhận, hãy kiểm tra danh sách trước khi thử lại. Lưu tin bằng trái tim không tạo đơn.'),
        ]),
        ('Rút đơn và ứng tuyển lại', [
            ('Trạng thái nào cho phép rút đơn?', 'Bạn có thể rút đơn ở bốn giai đoạn: đã nộp, đang xem xét, vào danh sách rút gọn hoặc đang phỏng vấn. Mở Việc đã ứng tuyển, chọn đúng vị trí và xác nhận Rút đơn nếu bạn không muốn tiếp tục.'),
            ('Khi nào không thể rút?', 'Đơn đã bị từ chối, đã được tuyển hoặc đã rút không thể rút thêm lần nữa. Nếu trạng thái vừa thay đổi, hãy tải lại danh sách trước khi thao tác. Bỏ lưu tin hay xóa CV không thay đổi trạng thái đơn.'),
            ('Đã rút đơn có được ứng tuyển lại không?', 'Có. Sau khi rút đơn, bạn có thể ứng tuyển lại nếu tin vẫn mở, còn hạn và đáp ứng điều kiện nhận hồ sơ. Khi gửi lại, hệ thống cập nhật CV, thư giới thiệu và thời điểm ứng tuyển trên đơn cũ, sau đó chuyển trạng thái về đã nộp.'),
            ('Ví dụ: gửi nhầm CV', 'Nếu đơn đang được xem xét và bạn muốn đổi CV, hãy kiểm tra hạn nhận hồ sơ trước khi rút. Khi tin đã đóng hoặc hết hạn, bạn không thể gửi lại dù vừa rút đơn thành công. Đổi CV mặc định không sửa đơn đã gửi.'),
        ]),
    ]),
    ('03-luu-viec-lam', 'Lưu và theo dõi việc làm', [
        ('Quản lý danh sách đã lưu', [
            ('Lưu việc làm có tác dụng gì?', 'Lưu tin giúp bạn đánh dấu một vị trí để đọc lại và so sánh với các lựa chọn khác. Lưu việc làm không tự động ứng tuyển, không gửi CV cho nhà tuyển dụng và không giữ chỗ trong đợt tuyển dụng.'),
            ('Đánh dấu một tin quan tâm', 'Đăng nhập tài khoản ứng viên, mở tin muốn theo dõi và nhấn biểu tượng trái tim. Vào Việc làm đã lưu để kiểm tra. Nếu dùng nhiều tài khoản, hãy đăng nhập lại đúng tài khoản đã lưu tin.'),
            ('Phân biệt các tin cùng tên', 'Hai tin cùng chức danh có thể do hai công ty khác nhau đăng hoặc có địa điểm và thời hạn khác nhau. Khi xem lại, hãy đối chiếu công ty, địa điểm làm việc, yêu cầu kinh nghiệm và hạn ứng tuyển của từng tin.'),
            ('Cách bỏ lưu một công việc', 'Nhấn lại trái tim trên tin đã đánh dấu để bỏ lưu. Thao tác này chỉ loại tin khỏi danh sách cá nhân. Bạn có thể lưu lại khi tin vẫn còn truy cập được. Bỏ lưu không xóa tin do công ty đăng.'),
        ]),
        ('Từ tin đã lưu đến đơn ứng tuyển', [
            ('Tin đã lưu có được gia hạn không?', 'Không. Hạn nhận hồ sơ không thay đổi khi bạn lưu tin. Nếu tin đã hết hạn, đã đóng hoặc không còn được phép hiển thị, bạn không thể dùng danh sách đã lưu để tiếp tục nộp hồ sơ cho tin đó.'),
            ('Muốn ứng tuyển vào tin đã lưu', 'Mở chi tiết tin và kiểm tra trạng thái nhận hồ sơ. Chọn Ứng tuyển, kiểm tra thông tin liên hệ, chọn CV và xác nhận gửi. Sau đó xem Việc đã ứng tuyển để theo dõi kết quả, thay vì dựa vào màu của trái tim.'),
            ('Bỏ lưu sau khi đã nộp đơn', 'Bỏ lưu việc làm không rút đơn, không đổi CV và không ảnh hưởng đến trạng thái xét tuyển. Để ngừng ứng tuyển, mở Việc đã ứng tuyển và dùng Rút đơn nếu trạng thái hiện tại cho phép.'),
            ('Khi không còn mở được tin cũ', 'Hãy kiểm tra tài khoản và thử tìm lại theo tên công ty hoặc chức danh. Nếu tin không còn nhận đơn, xem các vị trí tương tự đang mở. Mỗi tin khác cần một lần ứng tuyển riêng, kể cả khi cùng một công ty đăng.'),
        ]),
    ]),
]

for number, (slug, title, pages) in enumerate(documents, 1):
    pdf = canvas.Canvas(str(out / (slug + '.pdf')), pagesize=(595, 842))
    pdf.setTitle(title)
    pdf.setAuthor('MYCODER')

    def text(x, y, value, size=12, color='#314957', font='Arial'):
        assert x + pdfmetrics.stringWidth(value, font, size) <= 550, value
        pdf.setFillColor(color)
        pdf.setFont(font, size)
        pdf.drawString(x, y, value)

    for page, (heading, sections) in enumerate(pages, 1):
        text(46, 782, 'MYCODER', 17, '#00765A', 'Bold')
        text(331, 784, f'CHÍNH SÁCH ỨNG VIÊN     /     CS-0{number}', 11)
        pdf.setStrokeColor('#008965')
        pdf.line(46, 761, 549, 761)
        text(46, 712, title, 26, '#102F41', 'Bold')
        text(46, 681, heading, 16, '#00765A', 'Bold')
        for n, (question, answer) in enumerate(sections):
            y = 619 - n * 137
            text(46, y, f'{(page-1)*4+n+1:02}', 13, '#00765A', 'Bold')
            text(82, y, question, 14, '#102F41', 'Bold')
            lines = simpleSplit(answer, 'Arial', 12, 465)
            assert len(lines) <= 5
            for line, body in enumerate(lines):
                text(82, y - 26 - 19 * line, body)
        pdf.line(46, 85, 549, 85)
        text(46, 55, 'Phiên bản 2.0     /     23.12.2026', 10)
        text(480, 55, f'Trang {page}/2', 10)
        pdf.showPage()
    pdf.save()

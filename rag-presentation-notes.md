# Kịch bản trình bày chi tiết hệ thống RAG

## 1. Cách giải thích tổng quan

Em có thể mở đầu như sau:

> Hệ thống chatbot của em không trả lời trực tiếp bằng kiến thức của model. Với những câu hỏi liên quan đến dữ liệu của website như tin tuyển dụng, CV hoặc chính sách, hệ thống sẽ tìm dữ liệu liên quan trước, sau đó mới đưa dữ liệu tìm được cho model tạo câu trả lời. Đây là nguyên tắc Retrieval-Augmented Generation, viết tắt là RAG.

Có thể tách hệ thống thành ba giai đoạn:

1. **Retrieval:** tìm dữ liệu liên quan.
2. **Augmentation:** đưa dữ liệu và nguồn tham chiếu vào ngữ cảnh của model.
3. **Generation:** model sinh câu trả lời dựa trên dữ liệu đã truy xuất.

Điểm khác nhau giữa hai phiên bản nằm chủ yếu ở cách quyết định phải truy xuất dữ liệu nào và phải gọi luồng xử lý nào.

## 2. Hệ thống RAG phiên bản cũ

### 2.1. Các thành phần

Hệ thống cũ gồm:

- Frontend chat.
- Chat API.
- Model phân loại intent.
- Các route xử lý cố định.
- Elasticsearch cho lexical search.
- Vector index cho semantic search.
- MongoDB lưu dữ liệu nghiệp vụ.
- Model GPT để tổng hợp câu trả lời.

### 2.2. Luồng tổng quát

Khi người dùng hỏi, luồng chạy như sau:

```text
Người dùng
    |
    v
Chat API
    |
    v
Model phân loại intent
    |
    +--> route tìm việc
    +--> route xem chi tiết
    +--> route so sánh
    +--> route hỏi CV
    +--> route hỏi chính sách
    |
    v
Chuẩn hóa câu hỏi thành keyword và filter
    |
    v
Hybrid Search hoặc truy xuất dữ liệu tương ứng
    |
    v
MongoDB lấy thông tin đầy đủ
    |
    v
GPT tổng hợp câu trả lời
    |
    v
Câu trả lời + job cards
```

### 2.3. Ví dụ: tìm việc

Người dùng hỏi:

> Tìm cho tôi 3 việc backend ở Hà Nội.

Hệ thống cũ xử lý như sau:

1. Chat API nhận câu hỏi.
2. Model intent phân loại câu hỏi là `job_search`.
3. Route tìm việc trích xuất:
   - từ khóa: `backend`;
   - địa điểm: `Hà Nội`;
   - số lượng: `3`.
4. Hệ thống tạo embedding cho câu hỏi hoặc dùng embedding đã có của job.
5. Elasticsearch thực hiện lexical search dựa trên các từ khóa khớp trực tiếp.
6. Vector search tìm các job có ngữ nghĩa gần với “backend”.
7. Hai kết quả được kết hợp thành Hybrid Search.
8. Kết quả top K được dùng để lấy thông tin đầy đủ từ MongoDB.
9. GPT nhận danh sách job, công ty, địa điểm, mức lương và yêu cầu.
10. GPT tạo câu trả lời, còn frontend hiển thị thêm các job cards.

### 2.4. Ví dụ: hỏi tiếp

Người dùng hỏi tiếp:

> Lương tin thứ 2 là bao nhiêu?

Hệ thống phải dựa vào danh sách kết quả trước đó để biết “tin thứ 2” là job nào. Tuy nhiên, ở phiên bản cũ, việc lưu vị trí tham chiếu chưa đầy đủ và mỗi route thường xử lý riêng. Vì vậy hệ thống có thể:

- không biết “tin thứ 2” đang nói đến danh sách nào;
- gọi lại search thay vì lấy chi tiết job;
- mất các filter ở câu hỏi trước;
- hỏi lại người dùng dù ngữ cảnh đã đủ.

### 2.5. Hạn chế của hệ thống cũ

Hạn chế không nằm ở việc Hybrid Search sai về nguyên tắc, mà nằm ở lớp điều phối:

- Các intent được định nghĩa trước.
- Mỗi intent gắn với một route tương đối cứng.
- Câu hỏi thường bị rút gọn thành một chuỗi keyword.
- Câu hỏi nhiều ý khó xử lý.
- Khó kết hợp nhiều hành động trong một lượt.
- Khó giữ trạng thái tham chiếu như “tin 3”, “việc vừa tìm”, “xem tiếp”.
- Khi thêm chức năng mới phải thêm route và các điều kiện tương ứng.

## 3. Hệ thống Agentic RAG hiện tại

### 3.1. Các thành phần

Hệ thống hiện tại gồm:

- Frontend chat.
- Chat API.
- Chat Orchestrator.
- Session và conversation context.
- Agent Planner.
- Agent Tool Executor.
- Các tool nghiệp vụ.
- Hybrid Search cho job.
- Retrieval cho CV và chính sách.
- Answer Synthesizer.
- Elasticsearch, vector index và MongoDB.

### 3.2. Luồng tổng quát

```text
Người dùng
    |
    v
Chat API
    |
    v
Chat Orchestrator
    |
    +--> lịch sử hội thoại
    +--> search context hiện tại
    +--> job ids và vị trí job đang tham chiếu
    |
    v
Agent Planner
    |
    +--> xác định intent
    +--> trích xuất tham số
    +--> lập kế hoạch tool calls
    |
    v
Agent Tool Executor
    |
    +--> search_jobs
    +--> count_jobs
    +--> get_job_detail(s)
    +--> compare_jobs
    +--> search_resume_chunks
    +--> get_selected_resume
    +--> match_resume_to_jobs
    +--> search_policy_documents
    +--> model_knowledge
    |
    v
Evidence từ tool
    |
    v
Answer Synthesizer
    |
    +--> tổng hợp dữ liệu
    +--> kiểm tra nguồn
    +--> sinh câu trả lời
    |
    v
Câu trả lời + sources + job cards
```

### 3.3. Bước 1: nhận request và khôi phục context

Khi người dùng gửi câu hỏi, Orchestrator không chỉ lấy riêng câu hiện tại. Nó còn lấy:

- lịch sử các lượt chat;
- kết quả tìm job gần nhất;
- danh sách `job_ids` gần nhất;
- vị trí của job trong danh sách;
- trang hiện tại và số lượng item;
- CV được chọn hoặc CV mặc định;
- các bộ lọc đang còn hiệu lực.

Ví dụ sau câu:

> Tìm 5 việc frontend ở Hà Nội.

hệ thống lưu lại:

```text
query: frontend
location: Hà Nội
limit: 5
page: 1
job_ids: [job_1, job_2, job_3, job_4, job_5]
```

Nhờ vậy, câu hỏi:

> Lương tin thứ 3?

có thể ánh xạ trực tiếp `tin thứ 3` vào `job_3`, thay vì phải tìm kiếm lại từ đầu.

### 3.4. Bước 2: Agent Planner lập kế hoạch

Planner nhận:

- câu hỏi hiện tại;
- lịch sử hội thoại;
- context đang hoạt động;
- danh sách tool được phép dùng;
- cấu hình hệ thống.

Planner không trực tiếp truy cập database. Nhiệm vụ của Planner là tạo kế hoạch có cấu trúc, ví dụ:

```json
{
  "intent": "job_details",
  "answer_mode": "tool_grounded",
  "steps": [
    {
      "tool": "get_job_detail",
      "arguments": {
        "job_id": "job_3"
      }
    }
  ]
}
```

Với câu hỏi tìm việc, kế hoạch có thể là:

```json
{
  "intent": "job_search",
  "steps": [
    {
      "tool": "search_jobs",
      "arguments": {
        "query": "backend",
        "location": "Hà Nội",
        "limit": 3
      }
    }
  ]
}
```

### 3.5. Bước 3: Tool Executor thực thi

Executor nhận kế hoạch, kiểm tra tool và tham số, sau đó gọi service tương ứng. Mỗi tool trả về dữ liệu và trạng thái thực thi.

Ví dụ với `search_jobs`:

1. Nhận query và filter.
2. Chạy lexical search trên Elasticsearch.
3. Chạy semantic/vector search.
4. Kết hợp và xếp hạng kết quả.
5. Lấy metadata cần thiết từ MongoDB.
6. Trả về danh sách job, tổng số kết quả, trang hiện tại và nguồn.

Ví dụ với `get_job_detail`:

1. Nhận đúng `job_id` từ search context.
2. Truy vấn MongoDB.
3. Lấy thông tin job và công ty.
4. Trả về dữ liệu chi tiết cho Answer Synthesizer.

### 3.6. Các nhóm tool hiện tại

#### Nhóm tìm việc

- `search_jobs`: tìm job bằng keyword, filter và Hybrid Search.
- `count_jobs`: đếm số lượng job theo query/filter.

#### Nhóm chi tiết và so sánh

- `get_job_detail`: lấy một job.
- `get_job_details`: lấy nhiều job.
- `compare_jobs`: so sánh nhiều job theo lương hoặc thuộc tính liên quan.

#### Nhóm CV

- `get_selected_resume`: lấy CV mặc định.
- `search_resume_chunks`: tìm đoạn nội dung liên quan trong CV.
- `match_resume_to_jobs`: tìm job phù hợp với kỹ năng/nội dung CV.

#### Nhóm chính sách

- `search_policy_documents`: tìm trong các tài liệu chính sách đã upload và lập chỉ mục.

#### Nhóm kiến thức chung

- `model_knowledge`: dùng cho câu hỏi chung không cần dữ liệu riêng của website.

### 3.7. Bước 4: truy xuất dữ liệu

#### Với job

Job Search sử dụng hai nguồn điểm:

- **Lexical score:** các từ khóa trong câu hỏi có xuất hiện hoặc gần với dữ liệu job hay không.
- **Semantic score:** ý nghĩa của câu hỏi có gần với embedding của job hay không.

Sau đó hệ thống kết hợp hai nhánh để xếp hạng. MongoDB vẫn là nguồn thông tin nghiệp vụ đầy đủ, còn Elasticsearch/vector index chủ yếu phục vụ truy xuất nhanh.

#### Với CV

CV được chia thành các đoạn nội dung và lập chỉ mục. Khi người dùng hỏi về kỹ năng hoặc kinh nghiệm:

1. Câu hỏi được embedding.
2. Hệ thống tìm các đoạn CV gần nhất.
3. Các đoạn đó được đưa vào evidence.
4. Model trả lời dựa trên nội dung CV, không tự bịa thông tin ngoài CV.

#### Với chính sách

Tài liệu chính sách được upload, trích xuất và lập chỉ mục. Khi người dùng hỏi:

1. Tool tìm các đoạn chính sách liên quan.
2. Kết quả được đưa vào evidence.
3. Answer Synthesizer trả lời dựa trên tài liệu và có source tương ứng.

### 3.8. Bước 5: Answer Synthesizer

Answer Synthesizer nhận:

- câu hỏi;
- kế hoạch đã chạy;
- kết quả từng tool;
- evidence;
- các source id;
- context cần giữ lại.

Nó thực hiện ba nhiệm vụ:

1. Chỉ sử dụng dữ liệu mà tool trả về đối với câu hỏi nghiệp vụ.
2. Viết lại câu trả lời theo ngôn ngữ tự nhiên.
3. Trả về source/job cards để frontend hiển thị và phục vụ lượt hỏi tiếp theo.

Ví dụ kết quả API:

```json
{
  "answer": "Tin thứ 2 có mức lương từ 20 đến 35 triệu đồng...",
  "sources": [
    {
      "type": "job",
      "job_id": "job_2",
      "title": "Backend Developer"
    }
  ],
  "session_id": "..."
}
```

## 4. Ví dụ hoàn chỉnh của Agentic RAG

### Lượt 1

Người dùng:

> Tìm 3 việc backend ở Hà Nội.

Planner chọn:

```text
search_jobs(
  query = backend,
  location = Hà Nội,
  limit = 3
)
```

Tool thực hiện Hybrid Search, trả về ba job và lưu search context.

### Lượt 2

Người dùng:

> Lương tin thứ 2 là bao nhiêu?

Orchestrator đọc context:

```text
tin 1 -> job_1
tin 2 -> job_2
tin 3 -> job_3
```

Planner chọn:

```text
get_job_detail(job_id = job_2)
```

Hệ thống không search lại toàn bộ job. Nó lấy thẳng job được tham chiếu.

### Lượt 3

Người dùng:

> So sánh tin 2 với tin 3.

Planner chọn:

```text
compare_jobs(job_ids = [job_2, job_3])
```

Executor lấy hai job, sau đó Answer Synthesizer trình bày điểm khác nhau về lương, cấp bậc, địa điểm và hình thức làm việc.

### Lượt 4

Người dùng:

> Xem tiếp.

Planner đọc search context:

```text
page = 1
limit = 3
```

và chọn:

```text
search_jobs(
  query = backend,
  location = Hà Nội,
  page = 2,
  limit = 3
)
```

Các filter trước đó được giữ lại.

## 5. Vì sao chuyển đổi?

Em chuyển từ route-based RAG sang Agentic RAG vì ba lý do chính:

### Lý do 1: Route cũ bị giới hạn

Route cũ chỉ biết những nhóm câu hỏi đã được định nghĩa. Khi người dùng diễn đạt khác hoặc kết hợp nhiều yêu cầu, hệ thống dễ chọn sai route.

### Lý do 2: Khó quản lý hội thoại nhiều lượt

Các câu như:

- “Tin thứ 3 lương bao nhiêu?”
- “So sánh hai tin đó.”
- “Xem tiếp.”
- “Tìm việc phù hợp với CV này.”

đều cần sử dụng ngữ cảnh trước đó. Agentic RAG có search context và tool arguments để xử lý rõ ràng hơn.

### Lý do 3: Khó mở rộng

Ở hệ thống cũ, thêm chức năng mới thường phải:

1. thêm intent;
2. thêm route;
3. thêm điều kiện phân loại;
4. thêm logic xử lý riêng;
5. cập nhật câu trả lời.

Ở Agentic RAG, có thể thêm một tool mới và khai báo tool đó cho Planner. Planner có thể chọn tool dựa trên mục tiêu của người dùng.

## 6. Những gì không thay đổi

Việc chuyển sang Agentic RAG không có nghĩa là bỏ toàn bộ thành phần cũ:

- Hybrid Search vẫn được giữ cho tìm job.
- Elasticsearch vẫn phục vụ lexical retrieval.
- Vector index vẫn phục vụ semantic retrieval.
- MongoDB vẫn là nguồn dữ liệu nghiệp vụ.
- Model vẫn chỉ trả lời dựa trên evidence đối với câu hỏi cần dữ liệu.
- Tool list, schema, validation và timeout vẫn là các lớp kiểm soát.

Nói cách khác, thay đổi chính là **lớp điều phối và ra quyết định**, không phải xóa bỏ toàn bộ hệ thống truy xuất cũ.

## 7. Cách nói về các giới hạn hiện tại

Nếu thầy hỏi Agentic RAG có hoàn hảo không, có thể trả lời:

> Không có hệ thống LLM nào bảo đảm tuyệt đối cho mọi cách diễn đạt. Vì vậy em không để model tự do truy cập hệ thống mà giới hạn bằng danh sách tool, schema và các bước kiểm tra. Những câu hỏi cơ bản như tìm việc, xem chi tiết, đếm kết quả, so sánh, hỏi CV và hỏi chính sách đã có luồng xử lý riêng. Các câu hỏi quá mơ hồ hoặc ngoài phạm vi vẫn có thể cần hỏi lại để tránh trả lời sai.

## 8. Bài nói hoàn chỉnh

> Ban đầu em xây dựng hệ thống theo mô hình RAG có route cố định. Khi người dùng gửi câu hỏi, model sẽ phân loại câu hỏi vào một intent như tìm việc, xem chi tiết, so sánh, hỏi CV hoặc hỏi chính sách. Route tương ứng sẽ chuẩn hóa câu hỏi thành keyword và filter, gọi Hybrid Search hoặc truy vấn dữ liệu phù hợp. Với tìm việc, hệ thống kết hợp lexical search trên Elasticsearch và semantic search bằng vector embedding. Sau đó MongoDB cung cấp thông tin chi tiết, rồi GPT tổng hợp thành câu trả lời.
>
> Vấn đề là mô hình route-based phụ thuộc nhiều vào các intent đã định nghĩa. Khi người dùng hỏi nhiều ý, hỏi tiếp dựa trên kết quả trước đó hoặc dùng một cách diễn đạt mới, hệ thống dễ phân loại sai, mất filter hoặc không biết “tin thứ 2” đang nói đến job nào. Khi thêm chức năng mới, em cũng phải thêm route và các nhánh xử lý riêng.
>
> Vì vậy em chuyển sang Agentic RAG. Khi nhận câu hỏi, Orchestrator lấy thêm lịch sử hội thoại và search context hiện tại. Agent Planner sử dụng model để xác định mục tiêu, trích xuất tham số và lập kế hoạch gọi tool. Tool Executor chỉ thực thi các tool được cho phép, ví dụ search jobs, count jobs, xem chi tiết, so sánh, đọc CV, ghép CV với job hoặc tìm tài liệu chính sách.
>
> Sau khi tool chạy xong, hệ thống thu thập evidence từ kết quả. Answer Synthesizer dùng evidence đó để tạo câu trả lời tự nhiên và trả về source hoặc job cards. Ví dụ nếu người dùng tìm ba việc backend rồi hỏi lương tin thứ hai, hệ thống không tìm lại ngẫu nhiên mà dùng search context để ánh xạ tin thứ hai vào đúng job id, sau đó gọi tool xem chi tiết job đó.
>
> Em chuyển đổi vì muốn hệ thống linh hoạt hơn, giữ được ngữ cảnh nhiều lượt và dễ mở rộng tool mới. Tuy nhiên em vẫn giữ Hybrid Search, Elasticsearch, vector index và MongoDB. Agent chỉ thay đổi cách điều phối và quyết định sử dụng công cụ; các lớp schema, validation, danh sách tool được phép gọi và evidence vẫn được giữ để kiểm soát độ tin cậy.

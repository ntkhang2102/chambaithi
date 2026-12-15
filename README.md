# Chấm Bài Thi

Ứng dụng web chấm phiếu trắc nghiệm bằng camera điện thoại, chạy ngay trên trình duyệt. Không cần cài đặt và không gửi ảnh lên mạng.

**Mở app:** https://ntkhang2102.github.io/chambaithi/

## Tính năng

- **Đọc được 3 loại phiếu đang dùng**
  - Phiếu BGD – THPT 2025 (40 câu ABCD + 8 câu Đúng/Sai + 6 câu trả lời ngắn, SBD 6 số, mã đề 3 số). Phiếu in mực hồng hay photo đen trắng đều đọc được.
  - Phiếu chuẩn Bộ GD – in đen (SBD 8 số, mã đề 4 số).
  - ZipGrade – 50 câu ABCD (SBD 4 số, mã đề A–E).
  - ZipGrade – THPT 18 – 4 – 6 (SBD 4 số, mã đề A–D).
  - Ngoài ra có thể tự thiết kế và in **phiếu riêng**.
- **SBD hai dạng:** `7900xxxx` (8 số) và `xxxx` (4 số) được coi là cùng một học sinh. Danh sách lớp ghi dạng nào cũng ghép được; file CSV và Excel xuất ra dùng dạng 4 số.
- **Quét bằng camera:** camera tự nhận ra phiếu và tự chụp khi giữ yên. Chấm được cả phiếu nghiêng, xoay ngang, lộn ngược, giấy hơi cong hoặc có bóng đổ. Cũng chấm được từ ảnh có sẵn (chọn nhiều ảnh một lúc).
- **Cấu trúc đề linh hoạt:** chọn số câu dùng cho từng phần (Lý/Hoá/Sinh 18–4–6, Toán 12–4–6, Ngoại ngữ 40 câu, hoặc tuỳ chỉnh) và điểm từng phần.
- **Nhiều mã đề, quy về đề gốc:** mỗi mã đề có đáp án riêng. Nhập thứ tự câu so với đề gốc (dán được nguyên hàng từ sheet MADE), app có thể **tự sinh đáp án các mã đề từ đề gốc** và cảnh báo khi thứ tự câu không khớp đáp án.
- **Nhiều lớp trong một bài kiểm tra** (ví dụ cả khối 12). Mục **Lớp** có nút *Tải file mẫu* (CSV hoặc Excel, cột STT, SBD, HỌ, TÊN, LỚP) và *Tải lên danh sách*. Một file có thể chứa nhiều lớp – app tự tạo lớp theo cột LỚP.
- **Đồng bộ tài khoản:** đăng ký / đăng nhập bằng tên đăng nhập + mật khẩu (hoặc Google). Đăng nhập trên máy mới: dữ liệu cũ trên máy được thay bằng dữ liệu của tài khoản; mở app hoặc quay lại app là tự đồng bộ. Dùng cùng tài khoản trên nhiều điện thoại và máy tính thì lớp, đáp án, bài đã chấm tự đồng bộ; nút ↻ trên thanh tiêu đề để đồng bộ ngay.

## Xem kết quả ngay trên điện thoại

- Tab **Thống kê** có các mục *Tổng quan*, *Bảng điểm* (giống sheet E6), *Cả khối*, *Xếp hạng lớp* và *Câu sai*, xem trực tiếp trong app. Bảng vuốt ngang được, cột tên luôn hiện.
- Nút **Lưu ảnh / Chia sẻ** xuất bảng thành ảnh PNG giống hệt file Excel (cột, màu, khung, cỡ chữ) để gửi Zalo/Messenger.
- Nút **In** in thẳng bảng ra giấy A4 (đúng hướng ngang/dọc, bảng dài tự chia trang và lặp lại dòng tiêu đề), không cần tải file.
- *Tổng quan* có **biểu đồ cột xếp loại** (số học sinh và tỉ lệ từng loại).
- Danh sách bài thi **phân loại theo Môn** (chọn môn khi tạo bài; bài cũ tự nhận môn theo tên).
- **Xem lại từng bài**: tab *Kết quả* → bấm vào học sinh hoặc *Xem lại từng bài*: ảnh phiếu đã nắn thẳng, chạm ô để sửa Phần I/II, sửa Phần III (có đáp án bên dưới), bấm ‹ › hoặc vuốt ngang để chuyển bài.
- Mỗi bài chấm bằng camera được lưu kèm **ảnh phiếu đã đánh dấu** (xanh lá: đúng, đỏ: sai, xanh dương: đáp án đúng). Bấm vào học sinh ở tab *Kết quả* để xem lại.

## Kết quả xuất ra

1. **CSV kết quả**, đúng định dạng file `quiz-…-full.csv` của ZipGrade, chấm theo từng mã đề. Các file Excel thống kê đang dùng (dán vào sheet DATA) vẫn chạy được.
2. **Excel thống kê**, quy về một đề gốc. Các sheet kết quả đều dùng **hàm Excel lấy từ sheet DATA** (và bảng thứ tự câu ở sheet MÃ ĐỀ): sửa đáp án học sinh, đáp án đúng hay dán lại dữ liệu ZipGrade vào DATA thì bảng điểm, câu sai, xếp loại, xếp hạng tự tính lại. Mỗi sheet in vừa khổ A4:
   - Mỗi lớp một sheet (giống sheet E6): STT, SBD, họ tên, mã đề, điểm, điểm từng phần. Câu đúng ghi `1`, câu sai ghi đáp án học sinh tô (tô đỏ). Phần Đúng/Sai có cột điểm từng câu. Phần trả lời ngắn ghi `C` khi đúng. Kèm số học sinh sai và tỉ lệ sai từng câu, đáp án gốc, điểm trung bình / cao nhất / thấp nhất, phân bố điểm.
   - Cuối mỗi sheet lớp có bảng **xếp loại**: Xuất sắc (từ 9), Giỏi (8 – dưới 9), Khá (6,5 – dưới 8), Trung bình (5 – dưới 6,5), Yếu (dưới 5).
   - **CHUNG**: cả khối (khi chọn nhiều lớp).
   - **XẾP LOẠI**: mỗi lớp một dòng và dòng TỔNG: sĩ số, số bài, điểm TB / cao / thấp, số lượng và tỉ lệ từng loại.
   - **XẾP HẠNG LỚP**: tỉ lệ sai Phần 1, từng câu Đúng/Sai, cả phần Đúng/Sai, Phần 3, có xếp hạng (giống TK_CHITIET).
   - **THỐNG KÊ CÂU SAI**: theo đề gốc, gồm đáp án đúng, số bạn sai, % sai, số lượt chọn A/B/C/D, đáp án sai phổ biến nhất.
   - **MÃ ĐỀ**, **DATA**, **DS_LOP**.

## Cách dùng nhanh

1. **Lớp** → thêm lớp → *Nhập danh sách* (chọn file .xlsx hoặc dán từ Excel).
2. **Bài thi** → *Tạo bài kiểm tra* → chọn lớp, mẫu phiếu, cấu trúc đề.
3. **Đáp án** → thêm mã đề, gõ đáp án (VD `CADBB…`, Đúng/Sai `ĐSĐS SSĐĐ …`, trả lời ngắn `1500 40 9 1,18 …`), hoặc *Quét phiếu đáp án*. Có nhiều mã đề thì chọn mã gốc và nhập thứ tự câu.
4. **Chấm bài** → *Quét bài bằng camera*. Kiểm tra SBD, điểm, rồi bấm *Lưu* (hoặc bật *Tự lưu* trong Cài đặt).
5. **Thống kê** → tải *Excel thống kê* hoặc *CSV kết quả*.

Mẹo chụp: đặt phiếu phẳng trên bàn, đủ sáng, thấy đủ 4 ô vuông đen ở 4 góc.

Dữ liệu lưu trong trình duyệt của máy đang dùng; khi đăng nhập thì được đồng bộ lên tài khoản (Firebase). Ảnh phiếu đã chấm chỉ lưu trên máy đã chụp. Vào **Cài đặt → Sao lưu** để lưu file dự phòng.

Camera không hiện? Mở link bằng **Chrome (Android) / Safari (iPhone)**, không mở trong Zalo/Messenger, và cho phép quyền Camera.

## Bật đồng bộ (làm một lần)

1. Vào https://console.firebase.google.com → *Add project* (tắt Google Analytics cũng được).
2. *Build → Authentication → Get started → Sign-in method*: bật **Email/Password** (và **Google** nếu muốn). Trong *Settings → Authorized domains* thêm `ntkhang2102.github.io`.
3. *Build → Firestore Database → Create database* (chọn vùng `asia-southeast1`, *production mode*). Tab **Rules** dán:
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{db}/documents {
       match /users/{uid}/{doc=**} {
         allow read, write: if request.auth != null && request.auth.uid == uid;
       }
     }
   }
   ```
4. *Project settings → Your apps → Web (</>)* → đăng ký app → chép đoạn `firebaseConfig` vào `js/firebase-config.js` (thay `null`).

Ảnh phiếu đã chấm cũng được đồng bộ: mỗi ảnh nén thành ảnh xám ~60–80 KB, lưu ở `users/{uid}/imgs/{mã bài}` (Rules ở trên đã bao gồm). Máy khác chỉ tải ảnh khi mở xem bài đó. Trong tab *Kết quả* có nút **Tải ảnh (.zip)** và **Xoá ảnh trên tài khoản** (giữ điểm) khi hạn mức miễn phí 1 GB của Firestore gần đầy. Tắt được ở *Cài đặt → Đồng bộ*.

## Cài lên điện thoại

Mở link bằng Chrome (Android) hoặc Safari (iPhone) → *Thêm vào màn hình chính*. App dùng được cả khi không có mạng.

## Cấu trúc mã nguồn

| File | Vai trò |
|---|---|
| `js/scanner.js` | Nhận dạng phiếu: tìm ô định vị, nắn phối cảnh, bù cong giấy, đọc ô tô |
| `js/templates.js` | Toạ độ các mẫu phiếu BGD / ZipGrade, vẽ phiếu để in |
| `js/layout.js` | Dựng phiếu riêng |
| `js/report.js` | Chấm điểm, quy về đề gốc, xuất CSV ZipGrade và Excel thống kê |
| `js/xlsx.js` | Ghi/đọc file .xlsx (không dùng thư viện ngoài) |
| `js/app.js` | Giao diện |
| `js/sync.js`, `js/firebase-config.js` | Đồng bộ tài khoản (Firebase) |
| `js/worker.js`, `sw.js` | Chạy nhận dạng ở luồng riêng; lưu app để dùng offline |

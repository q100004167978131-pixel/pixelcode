# PixelCode 像素程式實驗室

網站：https://q100004167978131-pixel.github.io/pixelcode/

## 免金鑰版本

貼上 C# / Unity、C++ / Unreal 或 Python / Pygame 程式碼，以瀏覽器內的規則尋找移動、跳躍、射擊與追蹤的線索。顯示命中行、預設逐行解說與 YouTube 實機搜尋連結；多種機制可以切換，沒有足夠線索時會顯示無法辨識。

不需 API 金鑰、不呼叫模型、不執行或上傳貼碼，也不存入 localStorage／資料庫。YouTube 連結只包含內建遊戲關鍵字，不包含原碼；點開後由 YouTube 顯示搜尋結果。

規則只涵蓋部分常見寫法，可能誤判、漏判，無法替代編譯器或完整程式分析。註解與字串會從判斷中排除。每次最多 80 行、12,000 字元。每行解說是預設文字，未命中的行會明確標示不確定。

像素場景是額外的教學示意，使用預設參數，不代表還原原碼執行結果。影片連結是相似玩法搜尋，不代表任何商業遊戲使用了貼上的原碼。

## 建置

需要 Node.js 24，不需安裝依賴。

```
node scripts/build.mjs
node scripts/preview.mjs
```

本機預覽：http://127.0.0.1:4173 。public/ 是前端來源，public/rules.js 是純本機辨識器。scripts/build-pages.mjs 輸出靜態檔到 ../pixelcode-pages/，可直接發布至 GitHub Pages；它會為腳本與樣式產生版本網址，更新後避免讀到舊快取。

既有 Sites 以 Worker 內嵌相同前端檔案提供網站。原 /api/analyze 已停用（HTTP 410），不會產生模型用量。

字體：Fusion Pixel Font（繁體中文 12px proportional），依 SIL OFL 1.1 授權。來源與字體授權見 fonts/OFL.txt 與 fonts/LICENSES/（前端來源位於 public/fonts/）。

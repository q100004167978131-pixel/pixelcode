# PixelCode 像素程式實驗室

網站：[PixelCode](https://q100004167978131-pixel.github.io/pixelcode/)

以程式碼、逐行說明與互動像素演示，理解 2D 遊戲的移動、跳躍、射擊和追蹤。支援 C# / Unity、C++ / Unreal 與 Python / Pygame；附上 YouTube 與 bilibili 的相似玩法搜尋連結。

線上版可直接使用瀏覽器規則模式，無需金鑰。規則提供預設解說，不等於 AI 語意分析，也不會執行原碼。像素動畫是教學示意，不是編譯執行結果；影片搜尋不代表商業遊戲使用了這段原碼。

「我的解讀歷程」可保存多份程式、解說、分類、行號、閱讀位置與進度。點選歷程或分類即可還原，不會重新呼叫 AI；可搜尋名稱與分類，並依語言篩選。可備份及還原單份進度。資料只保存在各訪客自己的瀏覽器及網站網址下，不上傳公開儲存庫；共用同一瀏覽器設定檔會共用紀錄，沒有跨裝置同步。

線上版已接上獨立的雲端後端，可直接選擇 Gemini 或 OpenAI API，填入自己的 API 金鑰並按「套用金鑰」，再貼上整份程式開始解讀，不需啟動本機網站。每段最多 60 行，自動依序接續；錯誤、額度或速率限制時停止並保留已完成進度，重新開啟後可接續。每段都會把完整原碼及背景送給選擇的 AI 作上下文，長檔分段可能增加用量。

金鑰只暫存在目前頁面的記憶體，重新整理或關閉後需重新填入，不寫入歷程、備份、公開原始碼或後端資料庫。解讀時以 HTTPS 經本站雲端後端轉送至選定的 AI；程式與解說仍只保存在訪客自己的瀏覽器。後端不記錄金鑰、原碼或模型回覆內容。

取得金鑰：[Gemini AI Studio](https://aistudio.google.com/apikey)、[Gemini 官方教學](https://ai.google.dev/gemini-api/docs/api-key)、[OpenAI API 金鑰](https://platform.openai.com/api-keys)、[OpenAI 入門教學](https://developers.openai.com/api/docs/quickstart)。用量：[Gemini](https://aistudio.google.com/usage)、[OpenAI](https://platform.openai.com/usage)。Gemini 免費額度依專案、模型與地區；已開通帳務的金鑰可能收費。OpenAI API 計費與 ChatGPT 訂閱分開，API 需要自己的可用額度，皆非無限使用。

Ollama 和 ChatGPT 帳號方案解讀仍需本機版。GitHub Pages 僅託管前端，不包含任何 API 金鑰、登入憑證、本機模型或訪客原碼。雲端 API 後端：https://pixelcode-byok-api.q100004167978131.chatgpt.site 。本機與線上網址的瀏覽器紀錄各自獨立，需要時可用進度備份移轉。

視覺編輯器可改寫標題、說明、教學、按鈕與連結文字，調整字級、顏色、底色、對齊及區塊排版，並支援隱藏、還原、復原與重做。API 金鑰教學及之後新增的區塊也會自動加入編輯器；金鑰欄位值、訪客歷程與即時狀態不會納入版面備份。草稿可儲存、下載及匯入；線上儲存只影響目前瀏覽器，不會讓其他訪客看到，也不會自動變更公開網站。

網站採原創的 PROJECT／菁英計畫風格，沒有使用 Riot 美術素材。字體授權見 `fonts/OFL.txt` 與 `fonts/LICENSES/`。

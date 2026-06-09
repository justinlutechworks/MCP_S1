# MCP_S1 — MCP 本地 CRM 查詢示範專案

用 **TypeScript MCP Server** + **Python LangChain Client** + **本地 Ollama LLM** 串接，展示如何透過 MCP 協定讓 AI 模型呼叫自訂工具查詢 SQLite 資料庫。

---

## 架構總覽

```
使用者問題（自然語言）
        ↓
Python Client（client.py）
        ↓  LangChain 把問題餵給
本地 Ollama LLM（qwen3:14b）
        ↓  AI 判斷需要呼叫工具，產生 tool_call
MCP Client（Python mcp 套件）
        ↓  stdio 通訊
TypeScript MCP Server（my-mcp-server）
        ↓  SQL 查詢
SQLite 資料庫（crm.db，自動建立於專案根目錄）
        ↓  結果回傳
Ollama → 整理成自然語言回覆使用者
```

---

## 技術棧

| 層級 | 技術 |
|------|------|
| MCP Server | TypeScript + `@modelcontextprotocol/sdk` + `better-sqlite3` |
| MCP Client | Python + `mcp==1.27.2` |
| AI 框架 | LangChain (`langchain-core`, `langchain-ollama`) |
| 本地 LLM | Ollama `qwen3:14b`（9.3 GB）|
| 資料庫 | SQLite（`crm.db`，首次執行自動建立於專案根目錄）|
| 通訊方式 | stdio（標準輸入輸出，無需 HTTP）|

---

## 前置需求

請確認以下環境已安裝：

| 工具 | 版本需求 | 安裝指令 |
|------|----------|----------|
| Node.js | v20+ | https://nodejs.org |
| npm | v10+ | 隨 Node.js 一起安裝 |
| Python | 3.10+ | https://python.org |
| Ollama | 任意版本 | https://ollama.com |

---

## 完整還原步驟

### 第一步：Clone 專案

```bash
git clone <your-repo-url>
cd MCPTest
```

---

### 第二步：安裝並下載 Ollama 模型

先確認 Ollama 服務正在執行：

```bash
# 啟動 Ollama 服務（背景執行）
ollama serve &

# 下載 qwen3:14b 模型（約 9.3 GB，需要等待）
ollama pull qwen3:14b

# 確認模型已下載
ollama list
```

> **注意**：`qwen3:14b` 需要至少 16 GB RAM（或有足夠的 VRAM）。
> 如果記憶體不足，可改用 `qwen2.5:7b`（4.7 GB），詳見下方「常見問題排查」。

---

### 第三步：建置 TypeScript MCP Server

```bash
cd my-mcp-server

# 安裝 Node.js 依賴（含 better-sqlite3）
npm install

# 編譯 TypeScript → JavaScript
npm run build

# 確認 build/index.js 存在
ls build/
```

成功後會產生 `my-mcp-server/build/index.js`。

> **無需手動設定路徑**：MCP Server 的路徑與資料庫路徑皆已用程式動態解析，clone 後直接執行即可。

---

### 第四步：設定 Python Client 環境

```bash
# 回到專案根目錄
cd ..

# 進入 Client 資料夾
cd Client

# 建立 Python 虛擬環境
python3 -m venv venv

# 啟動虛擬環境
source venv/bin/activate          # Linux / macOS
# 或
venv\Scripts\activate             # Windows

# 安裝所有依賴（使用 requirements.txt 完整鎖版）
pip install -r requirements.txt
```

---

### 第五步：執行

確認 Ollama 服務正在執行後：

```bash
# 在 Client/ 目錄下，虛擬環境已啟動的狀態
cd Client
source venv/bin/activate

python client.py
```

---

## 預期執行輸出

```
正在透過 stdio 連接 TypeScript MCP Server...
MCP 握手成功！
從 MCP Server 偵測到工具: ['query_customer_info']
==================================================
query_customer_info
{'properties': {'keyword': {...}, 'tax_id': {...}}, ...}

使用者提問: 幫我用本地工具查一下客戶名稱關鍵字為[極客線上購物]的聯絡資訊
Ollama 思考中...
Ollama 決定呼叫工具: [{'name': 'query_customer_info', 'args': {'keyword': '極客線上購物'}, ...}]
正在請求 MCP Server 執行工具 [query_customer_info]，參數: {'keyword': '極客線上購物'}

================ 地端工具執行結果 ================
幫您找到 1 筆客戶資料：

公司名稱: 極客線上購物 (統編: 44444444)
客戶等級: [B]
聯絡窗口: 小陳
電子郵件: chen@geek.com
聯絡電話: 04-444-4444
----------------------------------------

將工具結果交回給 Ollama，正在整理最終回覆...

================ Ollama 最終回覆結果 ================
幫您找到 1 筆客戶資料：

**公司名稱**：極客線上購物 (統編: 44444444)
**客戶等級**：[B]
**聯絡窗口**：小陳
**電子郵件**：chen@geek.com
**聯絡電話**：04-444-4444

以上為查詢結果，請問是否需要進一步協助？
```

---

## 資料庫內容（自動建立）

首次執行時，MCP Server 會自動在**專案根目錄**建立 `crm.db` 並填入以下測試資料：

| 公司名稱 | 統一編號 | 聯絡人 | Email | 電話 | 等級 |
|---------|---------|--------|-------|------|------|
| 水果科技公司 | 11111111 | 小張 | zhang@fruit.com | 02-111-1111 | VIP |
| 藍天串流影音 | 22222222 | 小李 | lee@sky.com | 02-222-2222 | VIP |
| 雲端軟體新創 | 33333333 | 小王 | wang@cloud.com | 03-333-3333 | A |
| 極客線上購物 | 44444444 | 小陳 | chen@geek.com | 04-444-4444 | B |

---

## 可用的 MCP 工具

### `query_customer_info`

查詢 CRM 客戶資料，支援兩種查詢方式（二選一）：

| 參數 | 類型 | 說明 |
|------|------|------|
| `keyword` | string | 公司名稱關鍵字（模糊搜尋） |
| `tax_id` | string | 8 碼統一編號（精確查詢）|

---

## 專案目錄結構

```
MCPTest/
├── README.md                       # 本文件
├── .gitignore
├── package.json                    # 根目錄設定（無業務依賴）
│
├── my-mcp-server/                  # TypeScript MCP Server
│   ├── src/
│   │   └── index.ts               # ← 主程式：MCP Server + SQLite 邏輯
│   ├── build/
│   │   └── index.js               # 編譯後產物（npm run build 產生）
│   ├── package.json               # 含 better-sqlite3 依賴
│   ├── package-lock.json
│   └── tsconfig.json
│
└── Client/                         # Python MCP Client
    ├── client.py                   # ← 主程式：LangChain + Ollama + MCP Client
    ├── requirements.txt            # Python 依賴（完整鎖版）
    └── venv/                       # 虛擬環境（.gitignore 排除）
```

> `crm.db` 會在首次執行時自動建立於專案根目錄，已由 `.gitignore` 排除。

---

## 常見問題排查

### MCP Server 連接失敗
- 確認已在 `my-mcp-server/` 執行過 `npm install` 與 `npm run build`
- 確認 `my-mcp-server/build/index.js` 存在
- 確認 Ollama 服務正在執行（`ollama list`）

### Ollama 無回應
- 確認服務已啟動：`ollama serve`
- 確認模型已下載：`ollama pull qwen3:14b`
- 預設連線位置為 `http://localhost:11434`

### Python 套件安裝失敗
- 確認使用 Python 3.10+：`python3 --version`
- 確認虛擬環境已啟動（命令列前方出現 `(venv)`）
- 若有套件安裝錯誤，先升級 pip：`pip install --upgrade pip`

### 記憶體不足（qwen3:14b 太大）
`qwen3:14b` 需要約 16 GB RAM。記憶體不足時，改用 `qwen2.5:7b`（約 5 GB）：

1. 下載較小的模型：
   ```bash
   ollama pull qwen2.5:7b
   ```

2. 修改 `Client/client.py` 第 85 行：
   ```python
   llm = ChatOllama(model="qwen2.5:7b", temperature=0)
   ```

---

## 修改查詢問題

想測試不同的查詢，修改 `Client/client.py` 第 88 行：

```python
# 範例 1：用公司名稱關鍵字查詢
user_query = "幫我用本地工具查一下客戶名稱關鍵字為[水果科技公司]的聯絡資訊"

# 範例 2：用統一編號查詢
user_query = "幫我用本地工具查一下統一編號為 22222222 的客戶聯絡資訊"

# 範例 3：列出所有 VIP 客戶
user_query = "幫我查詢所有 VIP 等級的客戶"
```

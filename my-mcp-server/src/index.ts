import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ListToolsRequestSchema, CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import Database from "better-sqlite3";
import { fileURLToPath } from "url";
import path from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 1. 定義客戶資料列的介面
interface CustomerRow {
  id: number;
  company_name: string;
  tax_id: string;
  contact_person: string;
  email: string;
  phone: string;
  level: string;
}

// 2. 初始化 SQLite 資料庫，路徑固定在專案根目錄
const DB_PATH = path.resolve(__dirname, "../../crm.db");
const db = new Database(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_name TEXT NOT NULL,
    tax_id TEXT UNIQUE NOT NULL,
    contact_person TEXT,
    email TEXT,
    phone TEXT,
    level TEXT
  );
`);

// 塞入企業模擬數據
const rowCount = db.prepare("SELECT count(*) as count FROM customers").get() as { count: number };

if (rowCount.count === 0) {
  const insert = db.prepare(
    "INSERT INTO customers (company_name, tax_id, contact_person, email, phone, level) VALUES (?, ?, ?, ?, ?, ?)"
  );
  insert.run("水果科技公司", "11111111", "小張", "zhang@fruit.com", "02-111-1111", "VIP");
  insert.run("藍天串流影音", "22222222", "小李", "lee@sky.com",     "02-222-2222", "VIP");
  insert.run("雲端軟體新創", "33333333", "小王", "wang@cloud.com",  "03-333-3333", "A");
  insert.run("極客線上購物", "44444444", "小陳", "chen@geek.com",   "04-444-4444", "B");
}

// 3. 初始化 MCP Server
const server = new Server(
  {
    name: "crm-customer-server",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// 4. 工具列表
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "query_customer_info",
        description: "根據『客戶公司名稱關鍵字』或『統一編號（tax_id）』查詢企業客戶的詳細聯絡資訊與等級",
        inputSchema: {
          type: "object",
          properties: {
            keyword: {
              type: "string",
              description: "客戶公司名稱關鍵字，注意：在回傳確認時這欄參數名稱必須是 'keyword'。",
            },
            tax_id: {
              type: "string",
              description: "8 碼的客戶統一編號，例如 '11111111'。注意：在回傳確認時這欄參數名稱必須是 'tax_id'。",
            },
          },
        },
      },
    ],
  };
});

// 5. 工具執行邏輯
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === "query_customer_info") {
    if (!args) {
      return { isError: true, content: [{ type: "text", text: "錯誤：未提供任何查詢參數。" }] };
    }

    const typedArgs = args as { keyword?: string; tax_id?: string };
    const { keyword, tax_id } = typedArgs;

    if (!keyword && !tax_id) {
      return {
        isError: true,
        content: [{ type: "text", text: "請提供『客戶名稱關鍵字（keyword）』或『統一編號（tax_id）』其中一種查詢條件。" }],
      };
    }

    try {
      let rows: CustomerRow[] = [];

      if (tax_id) {
        rows = db.prepare("SELECT * FROM customers WHERE tax_id = ?").all(tax_id) as CustomerRow[];
      } else if (keyword) {
        rows = db.prepare("SELECT * FROM customers WHERE company_name LIKE ?").all(`%${keyword}%`) as CustomerRow[];
      }

      if (rows.length === 0) {
        return {
          content: [{ type: "text", text: "CRM 系統回傳：找不到符合條件的客戶資料。" }],
        };
      }

      let resultText = `幫您找到 ${rows.length} 筆客戶資料：\n\n`;
      rows.forEach((row) => {
        resultText += `公司名稱: ${row.company_name} (統編: ${row.tax_id})\n`;
        resultText += `客戶等級: [${row.level}]\n`;
        resultText += `聯絡窗口: ${row.contact_person}\n`;
        resultText += `電子郵件: ${row.email}\n`;
        resultText += `聯絡電話: ${row.phone}\n`;
        resultText += `----------------------------------------\n`;
      });

      return { content: [{ type: "text", text: resultText }] };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        isError: true,
        content: [{ type: "text", text: `CRM 資料庫查詢失敗: ${errorMessage}` }],
      };
    }
  }

  return {
    isError: true,
    content: [{ type: "text", text: `找不到指定的工具: ${name}` }],
  };
});

// 6. 啟動 Server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`CRM Customer MCP Server 已成功透過 stdio 啟動！（DB: ${DB_PATH}）`);
}

main().catch((error) => {
  console.error("Server 發生錯誤:", error);
  process.exit(1);
});

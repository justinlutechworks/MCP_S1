import os
import asyncio
from mcp import ClientSession
from mcp.client.stdio import stdio_client
from mcp import StdioServerParameters

from langchain_ollama import ChatOllama
from langchain_core.messages import HumanMessage, ToolMessage
from langchain_core.tools import StructuredTool

from pydantic import BaseModel, Field


class QueryCustomerInput(BaseModel):
    keyword: str | None = Field(
        default=None,
        description="客戶公司名稱關鍵字，例如：水果科技公司"
    )
    tax_id: str | None = Field(
        default=None,
        description="8碼統一編號"
    )


_BASE_DIR = os.path.dirname(os.path.abspath(__file__))
_SERVER_SCRIPT = os.path.normpath(
    os.path.join(_BASE_DIR, "..", "my-mcp-server", "build", "index.js")
)

SERVER_PARAMS = StdioServerParameters(
    command="node",
    args=[_SERVER_SCRIPT]
)


async def main():
    print("正在透過 stdio 連接 TypeScript MCP Server...")

    async with stdio_client(SERVER_PARAMS) as (read_stream, write_stream):
        async with ClientSession(read_stream, write_stream) as session:

            await session.initialize()
            print("MCP 握手成功！")

            mcp_tools_res = await session.list_tools()
            ts_tools = mcp_tools_res.tools
            print(f"從 MCP Server 偵測到工具: {[t.name for t in ts_tools]}")

            # 將 MCP 工具包裝成 LangChain 看得懂的 StructuredTool
            async def query_customer_info(
                keyword: str = None,
                tax_id: str = None
            ) -> str:
                arguments = {}
                if keyword:
                    arguments["keyword"] = keyword
                if tax_id:
                    arguments["tax_id"] = tax_id

                print(f"正在請求 MCP Server 執行工具 [query_customer_info]，參數: {arguments}")

                result = await session.call_tool(
                    "query_customer_info",
                    arguments=arguments
                )
                return result.content[0].text

            langchain_tools = [
                StructuredTool.from_function(
                    coroutine=query_customer_info,
                    name="query_customer_info",
                    description="查詢企業客戶資料",
                    args_schema=QueryCustomerInput
                ),
            ]

            for t in langchain_tools:
                print("=" * 50)
                print(t.name)
                if hasattr(t, "args_schema"):
                    print(t.args_schema.model_json_schema())

            # 初始化本地 Ollama LLM 並綁定工具
            llm = ChatOllama(model="qwen3:14b", temperature=0)
            llm_with_tools = llm.bind_tools(langchain_tools)

            user_query = "幫我用本地工具查一下客戶名稱關鍵字為[極客線上購物]的聯絡資訊"
            print(f"\n使用者提問: {user_query}")
            print("Ollama 思考中...")

            response = await llm_with_tools.ainvoke([HumanMessage(content=user_query)])

            if response.tool_calls:
                print(f"Ollama 決定呼叫工具: {response.tool_calls}")

                chat_history = [
                    HumanMessage(content=user_query),
                    response
                ]

                for tool_call in response.tool_calls:
                    selected_tool = next(
                        t for t in langchain_tools if t.name == tool_call["name"]
                    )
                    tool_output = await selected_tool.ainvoke(tool_call["args"])

                    print("\n================ 地端工具執行結果 ================")
                    print(tool_output)

                    chat_history.append(ToolMessage(
                        content=tool_output,
                        tool_call_id=tool_call["id"]
                    ))

                print("\n將工具結果交回給 Ollama，正在整理最終回覆...")
                final_response = await llm_with_tools.ainvoke(chat_history)

                print("\n================ Ollama 最終回覆結果 ================")
                print(final_response.content)

            else:
                print("\n================ Ollama 直接回覆 (未調用工具) ================")
                print(response.content)


if __name__ == "__main__":
    asyncio.run(main())

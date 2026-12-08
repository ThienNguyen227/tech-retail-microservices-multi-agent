import os
from typing import TypedDict

from dotenv import load_dotenv
from langchain_ollama import ChatOllama
from langchain_core.messages import SystemMessage

from langgraph.graph import (
    StateGraph,
    MessagesState,
    START,
    END,
)

from langgraph.prebuilt import ToolNode, tools_condition

from .product_prompt import PRODUCT_AGENT_PROMPT
from .product_tools.customer_session import (
    get_product_detail,
    search_product,
    compare_products,
)

load_dotenv()


# 1. LLM, Tools và State
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL")

if not OLLAMA_BASE_URL:
    raise RuntimeError(
        "Thiếu biến môi trường OLLAMA_BASE_URL."
    )


llm = ChatOllama(
    model=os.getenv("AGENT_MODEL", "qwen3.5:4b"),
    base_url=OLLAMA_BASE_URL,
    temperature=0,
    reasoning=False,
    num_ctx=int(os.getenv("AGENT_NUM_CTX", "32768")),
    num_predict=int(os.getenv("AGENT_NUM_PREDICT", "1024")),
    keep_alive=-1,
)


tools = [
    get_product_detail,
    search_product,
    compare_products,
]

llm_with_tools = llm.bind_tools(tools)


class ProductAgentState(MessagesState):
    task: str


class AgentRuntimeContext(TypedDict):
    user_id: str
    access_token: str


# 2. LLM Node
async def llm_node(state: ProductAgentState):
    task = state.get("task", "")

    messages = [
        SystemMessage(
            content=(
                PRODUCT_AGENT_PROMPT
                + "\n\n# CURRENT TASK FROM SUPERVISOR\n"
                + task
            )
        ),
        *state["messages"],
    ]

    response = await llm_with_tools.ainvoke(messages)

    response.name = "product_agent"

    return {
        "messages": [response],
    }


# 3. Graph
builder = StateGraph(
    ProductAgentState,
    context_schema=AgentRuntimeContext,
)

builder.add_node("llm", llm_node)

builder.add_node("tools", ToolNode(tools))

builder.add_edge(START, "llm")

builder.add_conditional_edges(
    "llm",
    tools_condition,
    {
        "tools": "tools",
        END: END,
    },
)

builder.add_edge("tools", "llm")


product_agent = builder.compile()

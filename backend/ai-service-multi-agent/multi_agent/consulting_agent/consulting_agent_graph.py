import os
from typing import TypedDict

from dotenv import load_dotenv
from langchain_ollama import ChatOllama
from langchain_core.messages import SystemMessage
from langgraph.graph import StateGraph, MessagesState, START, END
from langgraph.prebuilt import ToolNode, tools_condition

from .consulting_agent_prompt import CONSULTING_AGENT_PROMPT

# PRODUCT TOOLS
from ..product_agent.product_tools.customer_session import (
    search_product,
    get_product_detail,
    compare_products,
)

load_dotenv()


# 1. LLM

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


# 2. Tools

tools = [
    search_product,
    get_product_detail,
    compare_products,
]

llm_with_tools = llm.bind_tools(tools)


# 3. State và Runtime Context

class ConsultingAgentState(MessagesState):
    task: str


class AgentRuntimeContext(TypedDict):
    user_id: str
    access_token: str


# 4. LLM Node

async def llm_node(state: ConsultingAgentState):

    task = state.get("task", "")

    prompt = (
        CONSULTING_AGENT_PROMPT
        + "\n\n# SUPERVISOR TASK\n"
        + task
    )

    messages = [
        SystemMessage(content=prompt),
        *state["messages"],
    ]

    print("[CONSULTING AGENT] LLM START")

    response = await llm_with_tools.ainvoke(messages)

    response.name = "consulting_agent"

    if response.tool_calls:
        print(
            "[CONSULTING AGENT] TOOL CALLS:",
            [
                call["name"]
                for call in response.tool_calls
            ],
        )
    else:
        print("[CONSULTING AGENT] FINAL RESPONSE")

    return {
        "messages": [response],
    }


# 5. Graph

builder = StateGraph(
    ConsultingAgentState,
    context_schema=AgentRuntimeContext,
)

builder.add_node(
    "llm",
    llm_node,
)

builder.add_node(
    "tools",
    ToolNode(tools),
)

builder.add_edge(
    START,
    "llm",
)

builder.add_conditional_edges(
    "llm",
    tools_condition,
    {
        "tools": "tools",
        END: END,
    },
)

builder.add_edge(
    "tools",
    "llm",
)


# 6. Compile Graph

consulting_agent = builder.compile()
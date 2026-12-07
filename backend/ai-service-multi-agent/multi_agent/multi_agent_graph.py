import os
from typing import TypedDict, Literal

from dotenv import load_dotenv
from pydantic import BaseModel, Field
from langchain_ollama import ChatOllama
from langchain_core.messages import SystemMessage, HumanMessage, AIMessage
from langgraph.graph import StateGraph, MessagesState, START, END
from langgraph.checkpoint.mongodb import MongoDBSaver

from .multi_agent_database import mongo_client
from .supervisor_prompt import SUPERVISOR_PROMPT, AGENT_DESCRIPTIONS
from .user_agent.user_graph import user_agent
from .customer_agent.customer_graph import customer_agent

load_dotenv()


# 1. Cấu hình LLM
llm = ChatOllama(
    model=os.getenv("AGENT_MODEL", "qwen3.5:4b"),
    base_url=os.getenv("OLLAMA_BASE_URL"),
    temperature=0,
    reasoning=False,
    num_ctx=int(os.getenv("AGENT_NUM_CTX", "32768")),
    num_predict=int(os.getenv("AGENT_NUM_PREDICT", "1024")),
    keep_alive=-1,
)


# 2. State và Runtime Context
class MultiAgentState(MessagesState):
    next_agent: str
    task: str
    visited_agents: list[str]


class AgentRuntimeContext(TypedDict):
    user_id: str
    access_token: str


# 3. Structured Output
class SupervisorDecision(BaseModel):
    mode: Literal[
        "CHAT",
        "CAPABILITIES",
        "AGENT",
        "FINISH",
        "CLARIFY",
        "UNSUPPORTED",
    ] = Field(description="Chế độ xử lý yêu cầu của khách hàng.")

    next_agent: str = Field(
        description="Tên Agent khả dụng khi mode=AGENT, ngược lại là FINISH."
    )

    task: str = Field(
        description="Nhiệm vụ giao cho Agent khi mode=AGENT."
    )

    response: str = Field(
        description="Câu trả lời hội thoại thông thường khi mode=CHAT."
    )


supervisor_llm = llm.with_structured_output(
    SupervisorDecision,
    method="json_schema",
)


# 4. Đăng ký các Agent
AGENT_GRAPHS = {
    "user_agent": user_agent,
    "customer_agent": customer_agent,
    # "product_agent": product_agent,
    # "cart_agent": cart_agent,
    # "branch_agent": branch_agent,
    # "inventory_agent": inventory_agent,
    # "promotion_agent": promotion_agent,
    # "order_agent": order_agent,
    # "payment_agent": payment_agent,
    # "warranty_agent": warranty_agent,
}


# 5. Initialize Node
def initialize_node(state: MultiAgentState):
    return {
        "next_agent": "",
        "task": "",
        "visited_agents": [],
    }


# 6. Supervisor Node
async def supervisor_node(state: MultiAgentState):
    messages = state["messages"]
    visited_agents = state["visited_agents"]

    # 6.1. Danh sách Agent đã đăng ký
    registered_agents = {
        name: AGENT_DESCRIPTIONS[name]
        for name in AGENT_GRAPHS
    }

    # 6.2. Danh sách Agent chưa thực thi trong lượt hiện tại
    available_agents = {
        name: description
        for name, description in registered_agents.items()
        if name not in visited_agents
    }

    # 6.3. Lấy lịch sử hội thoại và kết quả Agent
    history = []
    results = {}

    for msg in messages:
        if isinstance(msg, HumanMessage):
            history.append(msg)
            results.clear()

        elif isinstance(msg, AIMessage) and not msg.tool_calls:
            if msg.name == "supervisor":
                history.append(msg)

            elif msg.name in visited_agents:
                if isinstance(msg.content, str) and msg.content.strip():
                    results[msg.name] = msg.content

    agent_response = "\n\n".join(results.values())

    # 6.4. Nếu tất cả Agent đã thực thi, trả kết quả
    if visited_agents and not available_agents:
        return {
            "next_agent": "FINISH",
            "task": "",
            "messages": [
                AIMessage(
                    name="supervisor",
                    content=agent_response or "Agent chưa có phản hồi.",
                )
            ],
        }

    # 6.5. Xây dựng Supervisor Prompt
    prompt = (
        SUPERVISOR_PROMPT
        + "\n\n# RUNTIME INFORMATION"
        + "\nAgent đã đăng ký: " + str(registered_agents)
        + "\nAgent khả dụng: " + str(available_agents)
        + "\nAgent đã thực thi: " + str(visited_agents)
    )

    # 6.6. Gọi Supervisor LLM
    decision = await supervisor_llm.ainvoke([
        SystemMessage(content=prompt),
        *history[-8:],
        *[
            AIMessage(name=name, content=result)
            for name, result in results.items()
        ],
    ])

    print("[SUPERVISOR]", decision.mode, decision.next_agent)

    # 6.7. Điều phối sang Agent
    if (
        decision.mode == "AGENT"
        and decision.next_agent in available_agents
        and decision.task.strip()
    ):
        return {
            "next_agent": decision.next_agent,
            "task": decision.task,
            "visited_agents": [
                *visited_agents,
                decision.next_agent,
            ],
        }

    # 6.8. Nếu đã có kết quả Agent, giữ nguyên kết quả
    if visited_agents:
        response = agent_response or "Agent chưa có phản hồi."

    # 6.9. Giới thiệu chức năng thực tế của hệ thống
    elif decision.mode == "CAPABILITIES":
        capabilities = "\n".join(
            f"- {description}"
            for description in registered_agents.values()
        )

        if capabilities:
            response = (
                "Tôi là trợ lý ảo của hệ thống bán lẻ công nghệ.\n\n"
                "Hiện tại, tôi hỗ trợ các chức năng sau:\n"
                f"{capabilities}"
            )
        else:
            response = (
                "Tôi là trợ lý ảo của hệ thống bán lẻ công nghệ. "
                "Hiện tại chưa có chức năng nghiệp vụ nào khả dụng."
            )

    # 6.10. Hội thoại thông thường
    elif decision.mode == "CHAT":
        response = decision.response.strip() or "Tôi có thể hỗ trợ gì cho bạn?"

    # 6.11. Nghiệp vụ chưa được hỗ trợ
    elif decision.mode == "UNSUPPORTED":
        response = "Chức năng này hiện chưa được hỗ trợ."

    # 6.12. Supervisor lựa chọn Agent chưa được đăng ký
    elif (
        decision.mode == "AGENT"
        and decision.next_agent not in registered_agents
    ):
        print("[SUPERVISOR] UNAVAILABLE AGENT:", decision.next_agent)

        response = "Chức năng này hiện chưa được hỗ trợ."

    # 6.13. Yêu cầu chưa rõ ràng hoặc quyết định không hợp lệ
    else:
        response = "Bạn vui lòng mô tả rõ hơn yêu cầu."

    # 6.14. Trả về kết quả
    return {
        "next_agent": "FINISH",
        "task": "",
        "messages": [
            AIMessage(
                name="supervisor",
                content=response,
            )
        ],
    }


# 7. Router
def route_after_supervisor(state: MultiAgentState):
    next_agent = state["next_agent"]

    if next_agent in AGENT_GRAPHS:
        return next_agent

    return END


# 8. Xây dựng Graph
builder = StateGraph(
    MultiAgentState,
    context_schema=AgentRuntimeContext,
)

builder.add_node("initialize", initialize_node)
builder.add_node("supervisor", supervisor_node)

for name, graph in AGENT_GRAPHS.items():
    builder.add_node(name, graph)
    builder.add_edge(name, "supervisor")

builder.add_edge(START, "initialize")
builder.add_edge("initialize", "supervisor")

builder.add_conditional_edges(
    "supervisor",
    route_after_supervisor,
    {**{name: name for name in AGENT_GRAPHS}, END: END},
)


# 9. Checkpointer và Compile
checkpointer = MongoDBSaver(
    mongo_client,
    db_name="multi_agent_service",
)

multi_agent = builder.compile(checkpointer=checkpointer)
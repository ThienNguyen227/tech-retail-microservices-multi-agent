import os
from time import perf_counter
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
from .product_agent.product_graph import product_agent
from .branch_agent.branch_graph import branch_agent
from .warranty_agent.warranty_graph import warranty_agent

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
    single_agent: bool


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
        description="Nhiệm vụ đầy đủ giao cho Agent khi mode=AGENT."
    )

    response: str = Field(
        description="Câu trả lời hội thoại thông thường khi mode=CHAT."
    )

    single_agent: bool = Field(
        default=False,
        description=(
            "True chỉ khi toàn bộ yêu cầu có thể được xử lý bởi một Agent "
            "đã đăng ký. False nếu cần nhiều Agent, có phần chưa được hỗ trợ "
            "hoặc chưa chắc chắn. False nếu mode khác AGENT."
        ),
    )


supervisor_llm = llm.with_structured_output(
    SupervisorDecision,
    method="json_schema",
)


# 4. Đăng ký các Agent
AGENT_GRAPHS = {
    "user_agent": user_agent,
    "customer_agent": customer_agent,
    "product_agent": product_agent,
    # "cart_agent": cart_agent,
    "branch_agent": branch_agent,
    # "inventory_agent": inventory_agent,
    # "promotion_agent": promotion_agent,
    # "order_agent": order_agent,
    # "payment_agent": payment_agent,
    "warranty_agent": warranty_agent,
}


# 5. Initialize Node
def initialize_node(state: MultiAgentState):
    return {
        "next_agent": "",
        "task": "",
        "visited_agents": [],
        "single_agent": False,
    }


# Hàm kết thúc điều phối: giữ nguyên phản hồi thực tế của Agent.
def finish_response(response: str, reason: str):
    print("[SUPERVISOR] FINISH", reason)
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


# 6. Supervisor Node
async def supervisor_node(state: MultiAgentState):
    messages = state["messages"]
    visited_agents = state.get("visited_agents", [])
    single_agent = state.get("single_agent", False)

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

    # 6.4. Kết thúc sớm nếu chỉ cần một Agent và đã có phản hồi.
    # Không gọi Supervisor LLM lần thứ hai.
    if (
        single_agent
        and len(visited_agents) == 1
        and visited_agents[0] in results
    ):
        return finish_response(agent_response, "SINGLE_AGENT")

    # 6.5. Không còn Agent khả dụng.
    if visited_agents and not available_agents:
        return finish_response(
            agent_response or "Agent chưa có phản hồi.",
            "NO_REMAINING_AGENTS",
        )

    # 6.6. Xây dựng Supervisor Prompt
    prompt = (
        SUPERVISOR_PROMPT
        + "\n\n# QUY TẮC BỔ SUNG CHO STRUCTURED OUTPUT\n"
        + "- single_agent=True chỉ khi một Agent đã đăng ký có thể xử lý "
        "toàn bộ yêu cầu hiện tại.\n"
        + "- Nếu single_agent=True, task phải bao gồm mọi yêu cầu thuộc "
        "Agent đó, không chỉ một phần yêu cầu.\n"
        + "- Nhiều Tool thuộc cùng một Agent vẫn là yêu cầu một Agent.\n"
        + "- Ví dụ: tìm kiếm và so sánh sản phẩm thuộc product_agent: True.\n"
        + "- Ví dụ: xem tài khoản và địa chỉ nhận hàng: False.\n"
        + "- Nếu có nghiệp vụ thuộc Agent khác, chưa được hỗ trợ hoặc "
        "chưa chắc chắn, single_agent=False.\n"
        + "- Nếu mode khác AGENT hoặc đã có Agent thực thi, "
        "single_agent=False.\n"
        + "- Không chọn lại Agent đã thực thi. Nếu không còn nghiệp vụ "
        "cần điều phối, chọn FINISH.\n"
        + "\n# RUNTIME INFORMATION"
        + "\nAgent đã đăng ký: " + str(registered_agents)
        + "\nAgent khả dụng: " + str(available_agents)
        + "\nAgent đã thực thi: " + str(visited_agents)
    )

    # 6.7. Gọi Supervisor LLM và đo thời gian
    started_at = perf_counter()

    decision = await supervisor_llm.ainvoke([
        SystemMessage(content=prompt),
        *history[-8:],
        *[
            AIMessage(name=name, content=result)
            for name, result in results.items()
        ],
    ])

    print(
        "[SUPERVISOR] DECISION",
        decision.mode,
        decision.next_agent,
        f"single_agent={decision.single_agent}",
        f"elapsed={perf_counter() - started_at:.2f}s",
    )

    # 6.8. Điều phối sang Agent nếu quyết định hợp lệ
    if (
        decision.mode == "AGENT"
        and decision.next_agent in available_agents
        and decision.task.strip()
    ):
        print("[SUPERVISOR] AGENT", decision.next_agent)

        return {
            "next_agent": decision.next_agent,
            "task": decision.task,
            "single_agent": (
                decision.single_agent if not visited_agents else False
            ),
            "visited_agents": [
                *visited_agents,
                decision.next_agent,
            ],
        }

    # 6.9. Nếu Supervisor chọn lại Agent đã chạy, không thực thi lại.
    if (
        decision.mode == "AGENT"
        and decision.next_agent in visited_agents
    ):
        print("[SUPERVISOR] SKIP VISITED AGENT:", decision.next_agent)

    # Nếu đã có kết quả Agent, giữ nguyên phản hồi.
    if visited_agents:
        response = agent_response or "Agent chưa có phản hồi."

    # 6.10. Giới thiệu chức năng thực tế của hệ thống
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

    # 6.11. Hội thoại thông thường
    elif decision.mode == "CHAT":
        response = decision.response.strip() or "Tôi có thể hỗ trợ gì cho bạn?"

    # 6.12. Nghiệp vụ chưa được hỗ trợ
    elif decision.mode == "UNSUPPORTED":
        response = "Chức năng này hiện chưa được hỗ trợ."

    # 6.13. Supervisor lựa chọn Agent chưa được đăng ký
    elif (
        decision.mode == "AGENT"
        and decision.next_agent not in registered_agents
    ):
        print("[SUPERVISOR] UNAVAILABLE AGENT:", decision.next_agent)
        response = "Chức năng này hiện chưa được hỗ trợ."

    # 6.14. Yêu cầu chưa rõ hoặc quyết định không hợp lệ
    else:
        response = "Bạn vui lòng mô tả rõ hơn yêu cầu."

    # 6.15. Trả về kết quả
    return finish_response(response, decision.mode)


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

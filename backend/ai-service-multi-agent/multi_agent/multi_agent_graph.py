import os

from typing import TypedDict

from dotenv import load_dotenv
from pydantic import BaseModel, Field

from langchain_ollama import ChatOllama

from langchain_core.messages import (
    SystemMessage,
    AIMessage,
)

from langgraph.graph import (
    StateGraph,
    MessagesState,
    START,
    END,
)

from langgraph.checkpoint.mongodb import MongoDBSaver

from .multi_agent_database import mongo_client

from .supervisor_prompt import (
    SUPERVISOR_PROMPT,
    AGENT_DESCRIPTIONS,
)


load_dotenv()


# ==================== ENVIRONMENT ====================

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL")

if not OLLAMA_BASE_URL:
    raise RuntimeError(
        "Thiếu biến môi trường OLLAMA_BASE_URL."
    )


# ==================== LLM CONFIGURATION ====================

llm = ChatOllama(
    model=os.getenv("AGENT_MODEL", "qwen3.5:4b"),
    base_url=OLLAMA_BASE_URL,
    temperature=0,
    reasoning=False,
    num_ctx=int(os.getenv("AGENT_NUM_CTX", "32768")),
    num_predict=int(os.getenv("AGENT_NUM_PREDICT", "1024")),
    keep_alive=-1,
)


# ==================== MULTI AGENT STATE ====================

class MultiAgentState(MessagesState):

    next_agent: str
    task: str
    visited_agents: list[str]


# ==================== RUNTIME CONTEXT ====================

class AgentRuntimeContext(TypedDict):

    user_id: str
    access_token: str


# ==================== STRUCTURED OUTPUT ====================

class SupervisorDecision(BaseModel):

    next_agent: str = Field(
        description="Tên Agent tiếp theo hoặc FINISH."
    )

    task: str = Field(
        description="Nhiệm vụ giao cho Agent."
    )

    response: str = Field(
        description="Phản hồi khách hàng khi chọn FINISH."
    )


supervisor_llm = llm.with_structured_output(
    SupervisorDecision,
    method="json_schema",
)


# ==================== IMPORT AGENT GRAPHS ====================

# from .user_agent.user_graph import user_agent
# from .customer_agent.customer_graph import customer_agent
# from .product_agent.product_graph import product_agent
# from .cart_agent.cart_graph import cart_agent
# from .branch_agent.branch_graph import branch_agent
# from .inventory_agent.inventory_graph import inventory_agent
# from .promotion_agent.promotion_graph import promotion_agent
# from .order_agent.order_graph import order_agent
# from .payment_agent.payment_graph import payment_agent
# from .warranty_agent.warranty_graph import warranty_agent


# ==================== REGISTER AGENT GRAPHS ====================

AGENT_GRAPHS = {

    # "user_agent": user_agent,
    # "customer_agent": customer_agent,
    # "product_agent": product_agent,
    # "cart_agent": cart_agent,
    # "branch_agent": branch_agent,
    # "inventory_agent": inventory_agent,
    # "promotion_agent": promotion_agent,
    # "order_agent": order_agent,
    # "payment_agent": payment_agent,
    # "warranty_agent": warranty_agent,

}


# ==================== INITIALIZE NODE ====================

def initialize_node(state: MultiAgentState):

    return {
        "next_agent": "",
        "task": "",
        "visited_agents": [],
    }


# ==================== SUPERVISOR NODE ====================

async def supervisor_node(state: MultiAgentState):

    messages = state.get("messages", [])

    visited_agents = state.get(
        "visited_agents",
        [],
    )

    # ==================== 1. AVAILABLE AGENTS ====================

    available_agents = {
        name: AGENT_DESCRIPTIONS[name]
        for name in AGENT_GRAPHS
        if name not in visited_agents
    }

    agent_list = "\n".join(
        f"- {name}: {description}"
        for name, description in available_agents.items()
    )

    if not agent_list:
        agent_list = "Không có Agent khả dụng."


    # ==================== 2. BUILD SYSTEM PROMPT ====================

    system_prompt = (
        SUPERVISOR_PROMPT
        + "\n\nAGENT KHẢ DỤNG:\n"
        + agent_list
        + "\n\nAGENT ĐÃ THỰC THI:\n"
        + str(visited_agents)
    )

    model_messages = [
        SystemMessage(content=system_prompt),
        *messages,
    ]


    # ==================== 3. CALL LLM ====================

    decision = await supervisor_llm.ainvoke(
        model_messages
    )

    if not isinstance(decision, SupervisorDecision):

        raise RuntimeError(
            "Supervisor trả về dữ liệu không hợp lệ."
        )


    # ==================== 4. FINISH ====================

    if decision.next_agent == "FINISH":

        return {
            "next_agent": "FINISH",
            "task": "",
            "messages": [
                AIMessage(
                    name="supervisor",
                    content=(
                        decision.response.strip()
                        or "Hệ thống chưa có phản hồi phù hợp."
                    ),
                )
            ],
        }


    # ==================== 5. VALIDATE DECISION ====================

    if (
        decision.next_agent not in available_agents
        or not decision.task.strip()
    ):

        return {
            "next_agent": "FINISH",
            "task": "",
            "messages": [
                AIMessage(
                    name="supervisor",
                    content=(
                        "Hệ thống chưa thể điều phối "
                        "yêu cầu này."
                    ),
                )
            ],
        }


    # ==================== 6. ROUTE TO AGENT ====================

    print(
        f"[SUPERVISOR] Next Agent: {decision.next_agent}"
    )

    return {
        "next_agent": decision.next_agent,

        "task": decision.task,

        "visited_agents": [
            *visited_agents,
            decision.next_agent,
        ],
    }


# ==================== ROUTER ====================

def route_after_supervisor(
    state: MultiAgentState,
):

    next_agent = state.get(
        "next_agent",
        "FINISH",
    )

    if next_agent in AGENT_GRAPHS:

        return next_agent

    return END


# ==================== BUILD MULTI AGENT GRAPH ====================

builder = StateGraph(
    MultiAgentState,
    context_schema=AgentRuntimeContext,
)


# ==================== REGISTER NODES ====================

builder.add_node(
    "initialize",
    initialize_node,
)

builder.add_node(
    "supervisor",
    supervisor_node,
)


# ==================== REGISTER SUBGRAPHS ====================

for agent_name, agent_graph in AGENT_GRAPHS.items():

    builder.add_node(
        agent_name,
        agent_graph,
    )

    builder.add_edge(
        agent_name,
        "supervisor",
    )


# ==================== REGISTER EDGES ====================

builder.add_edge(
    START,
    "initialize",
)

builder.add_edge(
    "initialize",
    "supervisor",
)


# ==================== CONDITIONAL EDGES ====================

builder.add_conditional_edges(
    "supervisor",
    route_after_supervisor,
    {
        **{
            name: name
            for name in AGENT_GRAPHS
        },

        END: END,
    },
)


# ==================== MONGODB CHECKPOINTER ====================

checkpointer = MongoDBSaver(
    mongo_client,
    db_name="multi_agent_service",
)


# ==================== COMPILE GRAPH ====================

multi_agent = builder.compile(
    checkpointer=checkpointer,
)
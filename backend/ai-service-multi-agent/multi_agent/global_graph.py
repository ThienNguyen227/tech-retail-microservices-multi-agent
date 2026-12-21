from typing import Literal, TypedDict

from langgraph.graph import StateGraph, START, END
from langgraph.runtime import Runtime
from langgraph.checkpoint.mongodb import MongoDBSaver

from .multi_agent_graph import MultiAgentState, multi_agent
from .admin_graph import admin_graph
from .multi_agent_database import mongo_client


# 1. GLOBAL STATE
# AdminAgentState hiện là tập con của MultiAgentState.
# Giữ đầy đủ các reducer và Business State của Customer.
class GlobalState(MultiAgentState):
    session: Literal["customer", "admin"]


class GlobalRuntimeContext(TypedDict):
    user_id: str
    access_token: str
    roles: list[str]
    session: Literal["customer", "admin"]


# 2. SESSION ROUTER

def session_router(
    state: GlobalState,
    runtime: Runtime[GlobalRuntimeContext],
):
    context = runtime.context or {}
    session = context.get("session")
    roles = context.get("roles")

    if not isinstance(roles, list) or not all(
        isinstance(role, str) for role in roles
    ):
        raise PermissionError("Role không hợp lệ.")

    if session == "customer":
        allowed = "CUSTOMER" in roles
    elif session == "admin":
        allowed = bool(set(roles) & {"ADMIN", "MANAGER", "EMPLOYEE"})
    else:
        raise PermissionError("Session không hợp lệ.")

    if not allowed:
        raise PermissionError("Không có quyền truy cập session.")

    # Không cho phép đổi session của một checkpoint đã tồn tại.
    if state.get("session") not in (None, session):
        raise PermissionError("Không được thay đổi session hội thoại.")

    print(f"[GLOBAL GRAPH] SESSION: {session}")
    return {"session": session}


def route_session(state: GlobalState):
    return state["session"]


# 3. BUILD GRAPH
builder = StateGraph(GlobalState, context_schema=GlobalRuntimeContext)

builder.add_node("session_router", session_router)
builder.add_node("customer_graph", multi_agent)
builder.add_node("admin_graph", admin_graph)

builder.add_edge(START, "session_router")
builder.add_conditional_edges(
    "session_router",
    route_session,
    {"customer": "customer_graph", "admin": "admin_graph"},
)
builder.add_edge("customer_graph", END)
builder.add_edge("admin_graph", END)


# 4. CHECKPOINTER
checkpointer = MongoDBSaver(mongo_client, db_name="multi_agent_service")
global_graph = builder.compile(checkpointer=checkpointer)

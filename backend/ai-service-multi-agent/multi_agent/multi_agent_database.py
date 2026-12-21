# import os

# from dotenv import load_dotenv
# from pymongo import MongoClient, ASCENDING, DESCENDING


# load_dotenv()


# # ==================== ENVIRONMENT ====================

# MONGODB_URI = os.getenv(
#     "MULTI_AGENT_SERVICE_MONGODB_URI"
# )

# if not MONGODB_URI:
#     raise RuntimeError(
#         "Thiếu MULTI_AGENT_SERVICE_MONGODB_URI."
#     )


# # ==================== MONGODB CONNECTION ====================

# mongo_client = MongoClient(
#     MONGODB_URI,
#     serverSelectionTimeoutMS=5000,
# )

# db = mongo_client["multi_agent_service"]


# # ==================== COLLECTIONS ====================

# conversations_collection = db["conversations"]

# messages_collection = db["messages"]


# # ==================== INDEXES ====================

# def create_indexes():

#     conversations_collection.create_index([
#         ("user_id", ASCENDING),
#         ("updated_at", DESCENDING),
#     ])

#     messages_collection.create_index([
#         ("conversation_id", ASCENDING),
#         ("created_at", ASCENDING),
#     ])

import os

from dotenv import load_dotenv
from pymongo import MongoClient, ASCENDING, DESCENDING


load_dotenv()


# ==================== ENVIRONMENT ====================

MONGODB_URI = os.getenv(
    "MULTI_AGENT_SERVICE_MONGODB_URI"
)

if not MONGODB_URI:
    raise RuntimeError(
        "Thiếu MULTI_AGENT_SERVICE_MONGODB_URI."
    )


# ==================== MONGODB CONNECTION ====================

mongo_client = MongoClient(
    MONGODB_URI,
    serverSelectionTimeoutMS=5000,
)

db = mongo_client["multi_agent_service"]


# ==================== COLLECTIONS ====================

conversations_collection = db["conversations"]

messages_collection = db["messages"]


# ==================== INDEXES ====================

def create_indexes():

    conversations_collection.create_index([
        ("user_id", ASCENDING),
        ("updated_at", DESCENDING),
    ])

    conversations_collection.create_index([
        ("user_id", ASCENDING),
        ("session", ASCENDING),
        ("access_scope", ASCENDING),
        ("updated_at", DESCENDING),
    ])

    messages_collection.create_index([
        ("conversation_id", ASCENDING),
        ("created_at", ASCENDING),
    ])

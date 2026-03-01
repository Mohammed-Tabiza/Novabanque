# test_adk.py
import httpx

response = httpx.post(
    "http://localhost:8000/adk",
    headers={"x-user-id": "test-user", "Content-Type": "application/json"},
    json={
        "thread_id": "test-thread-001",
        "run_id": "test-run-001",
        "messages": [
            {
                "role": "user",
                "content": "Bonjour, montre moi mes comptes",
                "id": "msg-001"
            }
        ],
        "state": {},
        "tools": [],
        "context": [],
        "forwardedProps": {}
    },
    timeout=60,
)

print("Status:", response.status_code)
for line in response.text.split("\n"):
    if line.strip():
        print(line)
# test_litellm.py — à placer dans le même dossier que agent.py
import litellm
litellm.set_verbose = True

response = litellm.completion(
    model="ollama/minimax-m2.5:cloud",
    api_base="http://127.0.0.1:11434",
    api_key="ollama",
    custom_llm_provider="ollama",
    messages=[{"role": "user", "content": "Dis bonjour en français"}],
)

print("✅ Réponse :", response.choices[0].message.content)
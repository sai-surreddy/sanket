interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export async function callNvidiaNemotronJson<T>(
  messages: ChatMessage[],
  maxTokens = 1600
): Promise<T> {
  const apiKey = process.env.NVIDIA_API_KEY;
  const baseUrl =
    process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1";
  const model =
    process.env.NVIDIA_MODEL || "nvidia/nemotron-3.5-lightning-30b-a3b";

  if (!apiKey) {
    throw new Error("NVIDIA_API_KEY is not configured in environment.");
  }

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.15,
      max_tokens: maxTokens,
      chat_template_kwargs: { enable_thinking: false },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`NVIDIA NIM error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string | null } }[];
  };

  const rawContent = data.choices?.[0]?.message?.content;
  if (!rawContent) {
    throw new Error("NVIDIA Nemotron returned empty content.");
  }

  return parseJsonFromModel<T>(rawContent);
}

function parseJsonFromModel<T>(raw: string): T {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    return JSON.parse(candidate) as T;
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error(`Failed to parse JSON from model output: ${trimmed.slice(0, 200)}`);
  }
}

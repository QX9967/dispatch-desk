import { loginDestination } from "@/lib/auth";
import { InputError } from "@/lib/input";

function response(body: { destination: string } | { error: string }, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  // The header requires a CORS preflight for cross-origin browser requests.
  if (request.headers.get("x-shudu-login") !== "1") return response({ error: "登录请求无效，请刷新后再试。" }, 403);
  let data: FormData;
  try {
    data = await request.formData();
  } catch {
    return response({ error: "登录请求无效，请刷新后再试。" }, 400);
  }
  try {
    return response({ destination: await loginDestination(data) });
  } catch (error) {
    if (error instanceof InputError) return response({ error: error.message }, 400);
    console.error("Login request failed", error);
    return response({ error: "登录服务暂时不可用，请稍后点击登录重试。" }, 503);
  }
}

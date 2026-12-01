import { authClient } from "@/lib/auth-client"
import { apiURL } from "@/lib/config"

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

type Envelope<T> = { data: T; message?: string }

export async function apiFetch<T>(path: string, init?: { method?: "GET" | "POST" | "DELETE"; body?: unknown }) {
  const res = await fetch(`${apiURL}/api${path}`, {
    method: init?.method ?? "GET",
    headers: {
      cookie: await authClient.getCookie(),
      ...(init?.body !== undefined && { "content-type": "application/json" }),
    },
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    credentials: "omit",
  })

  const body = (await res.json().catch(() => null)) as ErrorBody<T> | null
  if (!res.ok) throw new ApiError(res.status, errorMessage(body) ?? `Request failed (${res.status})`)

  return (body as Envelope<T> | null)?.data as T
}

type ErrorBody<T> = Envelope<T> & { message?: string | string[] }

const errorMessage = (body: { message?: string | string[] } | null) =>
  Array.isArray(body?.message) ? body.message[0] : body?.message

const OFFLINE = "Couldn't reach ResumeLens. Check your connection and try again."


export async function apiUpload<T>(
  path: string,
  file: { uri: string; name: string; type: string },
  onProgress?: (fraction: number) => void,
) {
  const cookie = await authClient.getCookie()
  const body = new FormData()
  // React Native's FormData takes a { uri, name, type } object and streams the file from disk
  body.append("file", file as unknown as Blob)

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("POST", `${apiURL}/api${path}`)
    xhr.setRequestHeader("cookie", cookie)
    xhr.withCredentials = false
    xhr.responseType = "json"
    xhr.timeout = 120_000

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total)
    }
    xhr.onload = () => {
      const response = xhr.response as ErrorBody<T> | null
      if (xhr.status >= 200 && xhr.status < 300 && response) resolve(response.data)
      else reject(new ApiError(xhr.status, errorMessage(response) ?? `Upload failed (${xhr.status})`))
    }
    xhr.onerror = () => reject(new ApiError(0, OFFLINE))
    xhr.ontimeout = () => reject(new ApiError(0, "The upload took too long. Check your connection and try again."))

    xhr.send(body)
  })
}

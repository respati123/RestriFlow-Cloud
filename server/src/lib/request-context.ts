import { AsyncLocalStorage } from 'node:async_hooks'

export interface RequestContext {
  requestId: string
  method?: string
  route?: string
  userId?: string
  workspaceId?: string
}

const store = new AsyncLocalStorage<RequestContext>()

export function runWithRequest<T>(context: RequestContext, fn: () => Promise<T>): Promise<T> {
  return store.run(context, fn)
}

export function currentRequest(): RequestContext | undefined {
  return store.getStore()
}

export function currentRequestId(): string {
  return store.getStore()?.requestId ?? ''
}

/** Records who is calling and which workspace they named, so every later log line of this request carries it. */
export function identifyRequest(fields: Pick<RequestContext, 'userId' | 'workspaceId'>): void {
  Object.assign(store.getStore() ?? {}, fields)
}

import { AsyncLocalStorage } from 'node:async_hooks';

export const chromeTargetScope = new AsyncLocalStorage();

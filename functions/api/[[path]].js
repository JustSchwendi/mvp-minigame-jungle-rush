import { handleApi } from '../../backend/api.js';
export function onRequest(context) {
  return handleApi(context.request, context.env.DB, context.env.ADMIN_PASSWORD);
}

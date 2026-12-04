/**
 * 通用校验与错误处理工具
 * ------------------------------------------------------------
 * 后端必须自己校验一遍数据：前端校验只是体验，后端校验才是安全底线。
 */

/** 业务异常：带 HTTP 状态码，交给全局错误处理中间件统一返回 */
class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** 去掉首尾空格，非字符串直接返回空串 */
function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** 必填文本校验 */
function requireText(value, field, { min = 1, max = 50 } = {}) {
  const text = clean(value);
  if (text.length < min) throw new ApiError(400, `${field}不能为空`);
  if (text.length > max) throw new ApiError(400, `${field}不能超过 ${max} 个字符`);
  return text;
}

/** 非负整数校验（数量、安全库存） */
function requireInt(value, field, { min = 0, max = 1000000 } = {}) {
  const num = Number(value);
  if (!Number.isInteger(num)) throw new ApiError(400, `${field}必须是整数`);
  if (num < min) throw new ApiError(400, `${field}不能小于 ${min}`);
  if (num > max) throw new ApiError(400, `${field}不能大于 ${max}`);
  return num;
}

/** 非负小数校验（单价） */
function requirePrice(value, field) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) throw new ApiError(400, `${field}必须是不小于 0 的数字`);
  if (num > 1000000) throw new ApiError(400, `${field}数值过大`);
  return Math.round(num * 100) / 100;
}

/** 手机号：允许为空，填了就校验格式 */
function optionalPhone(value) {
  const phone = clean(value);
  if (!phone) return null;
  if (!/^1[3-9]\d{9}$/.test(phone) && !/^\d{6,20}$/.test(phone)) {
    throw new ApiError(400, '手机号格式不正确');
  }
  return phone;
}

/** 路径参数 id 校验 */
function requireId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, 'ID 参数不合法');
  return id;
}

/** 白名单取值，防止把用户输入直接拼进 SQL */
function pickEnum(value, allowed, fallback = allowed[0]) {
  return allowed.includes(value) ? value : fallback;
}

module.exports = { ApiError, clean, requireText, requireInt, requirePrice, optionalPhone, requireId, pickEnum };
// node_modules/cosmokit/lib/index.mjs
function isNullable(value) {
  return value === null || value === void 0;
}
function defineProperty(object, key, value) {
  return Object.defineProperty(object, key, { writable: true, value, enumerable: false });
}
function is(type, value) {
  if (arguments.length === 1) return (value2) => is(type, value2);
  return type in globalThis && value instanceof globalThis[type] || Object.prototype.toString.call(value).slice(8, -1) === type;
}
function isArrayBufferLike(value) {
  return is("ArrayBuffer", value) || is("SharedArrayBuffer", value);
}
function isArrayBufferSource(value) {
  return isArrayBufferLike(value) || ArrayBuffer.isView(value);
}
var Binary;
((Binary2) => {
  Binary2.is = isArrayBufferLike;
  Binary2.isSource = isArrayBufferSource;
  function fromSource(source) {
    if (ArrayBuffer.isView(source)) {
      return source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
    } else {
      return source;
    }
  }
  Binary2.fromSource = fromSource;
  function toBase64(source) {
    source = fromSource(source);
    if (typeof Buffer !== "undefined") {
      return Buffer.from(source).toString("base64");
    }
    let binary = "";
    const bytes = new Uint8Array(source);
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }
  Binary2.toBase64 = toBase64;
  function fromBase64(source) {
    if (typeof Buffer !== "undefined") return fromSource(Buffer.from(source, "base64"));
    return Uint8Array.from(atob(source), (c) => c.charCodeAt(0));
  }
  Binary2.fromBase64 = fromBase64;
  function toHex(source) {
    source = fromSource(source);
    if (typeof Buffer !== "undefined") return Buffer.from(source).toString("hex");
    return Array.from(new Uint8Array(source), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  Binary2.toHex = toHex;
  function fromHex(source) {
    if (typeof Buffer !== "undefined") return fromSource(Buffer.from(source, "hex"));
    const hex = source.length % 2 === 0 ? source : source.slice(0, source.length - 1);
    const buffer = [];
    for (let i = 0; i < hex.length; i += 2) {
      buffer.push(parseInt(`${hex[i]}${hex[i + 1]}`, 16));
    }
    return Uint8Array.from(buffer).buffer;
  }
  Binary2.fromHex = fromHex;
})(Binary || (Binary = {}));
var base64ToArrayBuffer = Binary.fromBase64;
var arrayBufferToBase64 = Binary.toBase64;
var hexToArrayBuffer = Binary.fromHex;
var arrayBufferToHex = Binary.toHex;
var Time;
((Time2) => {
  Time2.millisecond = 1;
  Time2.second = 1e3;
  Time2.minute = Time2.second * 60;
  Time2.hour = Time2.minute * 60;
  Time2.day = Time2.hour * 24;
  Time2.week = Time2.day * 7;
  let timezoneOffset = (/* @__PURE__ */ new Date()).getTimezoneOffset();
  function setTimezoneOffset(offset) {
    timezoneOffset = offset;
  }
  Time2.setTimezoneOffset = setTimezoneOffset;
  function getTimezoneOffset() {
    return timezoneOffset;
  }
  Time2.getTimezoneOffset = getTimezoneOffset;
  function getDateNumber(date = /* @__PURE__ */ new Date(), offset) {
    if (typeof date === "number") date = new Date(date);
    if (offset === void 0) offset = timezoneOffset;
    return Math.floor((date.valueOf() / Time2.minute - offset) / 1440);
  }
  Time2.getDateNumber = getDateNumber;
  function fromDateNumber(value, offset) {
    const date = new Date(value * Time2.day);
    if (offset === void 0) offset = timezoneOffset;
    return new Date(+date + offset * Time2.minute);
  }
  Time2.fromDateNumber = fromDateNumber;
  const numeric = /\d+(?:\.\d+)?/.source;
  const timeRegExp = new RegExp(`^${[
    "w(?:eek(?:s)?)?",
    "d(?:ay(?:s)?)?",
    "h(?:our(?:s)?)?",
    "m(?:in(?:ute)?(?:s)?)?",
    "s(?:ec(?:ond)?(?:s)?)?"
  ].map((unit) => `(${numeric}${unit})?`).join("")}$`);
  function parseTime(source) {
    const capture = timeRegExp.exec(source);
    if (!capture) return 0;
    return (parseFloat(capture[1]) * Time2.week || 0) + (parseFloat(capture[2]) * Time2.day || 0) + (parseFloat(capture[3]) * Time2.hour || 0) + (parseFloat(capture[4]) * Time2.minute || 0) + (parseFloat(capture[5]) * Time2.second || 0);
  }
  Time2.parseTime = parseTime;
  function parseDate(date) {
    const parsed = parseTime(date);
    if (parsed) {
      date = Date.now() + parsed;
    } else if (/^\d{1,2}(:\d{1,2}){1,2}$/.test(date)) {
      date = `${(/* @__PURE__ */ new Date()).toLocaleDateString()}-${date}`;
    } else if (/^\d{1,2}-\d{1,2}-\d{1,2}(:\d{1,2}){1,2}$/.test(date)) {
      date = `${(/* @__PURE__ */ new Date()).getFullYear()}-${date}`;
    }
    return date ? new Date(date) : /* @__PURE__ */ new Date();
  }
  Time2.parseDate = parseDate;
  function format(ms) {
    const abs = Math.abs(ms);
    if (abs >= Time2.day - Time2.hour / 2) {
      return Math.round(ms / Time2.day) + "d";
    } else if (abs >= Time2.hour - Time2.minute / 2) {
      return Math.round(ms / Time2.hour) + "h";
    } else if (abs >= Time2.minute - Time2.second / 2) {
      return Math.round(ms / Time2.minute) + "m";
    } else if (abs >= Time2.second) {
      return Math.round(ms / Time2.second) + "s";
    }
    return ms + "ms";
  }
  Time2.format = format;
  function toDigits(source, length = 2) {
    return source.toString().padStart(length, "0");
  }
  Time2.toDigits = toDigits;
  function template(template2, time = /* @__PURE__ */ new Date()) {
    return template2.replace("yyyy", time.getFullYear().toString()).replace("yy", time.getFullYear().toString().slice(2)).replace("MM", toDigits(time.getMonth() + 1)).replace("dd", toDigits(time.getDate())).replace("hh", toDigits(time.getHours())).replace("mm", toDigits(time.getMinutes())).replace("ss", toDigits(time.getSeconds())).replace("SSS", toDigits(time.getMilliseconds(), 3));
  }
  Time2.template = template;
})(Time || (Time = {}));

// node_modules/cordis/lib/index.js
var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var kValidationError = /* @__PURE__ */ Symbol.for("ValidationError");
function formatPath(path) {
  return ValidationError.normalizePath(path).map(String).join(".");
}
__name(formatPath, "formatPath");
var ValidationError = class extends TypeError {
  /**
   * Create a `ValidationError` from {@link https://standardschema.dev/ | Standard Schema} validation issues.
   * @param message - summary prefix prepended to the formatted issue list (defaults to `'invalid config'`).
   */
  constructor(issues, message = "invalid config") {
    super(`${message}:
` + issues.map((issue) => {
      if (issue.path?.length) {
        return `  - ${issue.message} (at ${formatPath(issue.path)})`;
      } else {
        return `  - ${issue.message}`;
      }
    }).join("\n"));
    this.issues = issues;
  }
  issues;
  static {
    __name(this, "ValidationError");
  }
  /** Test whether `error` is a `ValidationError`. */
  static is(error) {
    return !!error?.[kValidationError];
  }
  /**
   * Extract plain property keys from a Standard Schema issue path.
   * @hidden
   */
  static normalizePath(path = []) {
    return path.map((segment) => typeof segment === "object" ? segment.key : segment);
  }
};
Object.defineProperties(ValidationError.prototype, {
  name: { value: "ValidationError", writable: true, configurable: true },
  [kValidationError]: { value: true }
});
var symbols = {
  // internal symbols
  shadow: /* @__PURE__ */ Symbol.for("cordis.shadow"),
  caller: /* @__PURE__ */ Symbol.for("cordis.caller"),
  receiver: /* @__PURE__ */ Symbol.for("cordis.receiver"),
  original: /* @__PURE__ */ Symbol.for("cordis.original"),
  decorator: /* @__PURE__ */ Symbol.for("cordis.decorator"),
  initHooks: /* @__PURE__ */ Symbol.for("cordis.initHooks"),
  checkProto: /* @__PURE__ */ Symbol.for("cordis.checkProto"),
  // context symbols
  root: /* @__PURE__ */ Symbol.for("cordis.root"),
  filter: /* @__PURE__ */ Symbol.for("cordis.filter"),
  isolate: /* @__PURE__ */ Symbol.for("cordis.isolate"),
  intercept: /* @__PURE__ */ Symbol.for("cordis.intercept"),
  events: /* @__PURE__ */ Symbol.for("cordis.events"),
  services: /* @__PURE__ */ Symbol.for("cordis.services"),
  components: /* @__PURE__ */ Symbol.for("cordis.components"),
  // service symbols
  init: /* @__PURE__ */ Symbol.for("cordis.init"),
  check: /* @__PURE__ */ Symbol.for("cordis.check"),
  invoke: /* @__PURE__ */ Symbol.for("cordis.invoke"),
  metadata: /* @__PURE__ */ Symbol.for("cordis.metadata"),
  extend: /* @__PURE__ */ Symbol.for("cordis.extend"),
  tracker: /* @__PURE__ */ Symbol.for("cordis.tracker"),
  mergeIntercept: /* @__PURE__ */ Symbol.for("cordis.mergeIntercept"),
  resolveIntercept: /* @__PURE__ */ Symbol.for("cordis.resolveIntercept")
};
var GeneratorFunction = function* () {
}.constructor;
var AsyncGeneratorFunction = async function* () {
}.constructor;
function isConstructor(func) {
  if (!func.prototype) return false;
  if (func instanceof GeneratorFunction) return false;
  if (AsyncGeneratorFunction !== Function && func instanceof AsyncGeneratorFunction) return false;
  return true;
}
__name(isConstructor, "isConstructor");
function joinPrototype(proto1, proto2) {
  if (proto1 === Object.prototype) return proto2;
  const result = Object.create(joinPrototype(Object.getPrototypeOf(proto1), proto2));
  for (const key of Reflect.ownKeys(proto1)) {
    Object.defineProperty(result, key, Object.getOwnPropertyDescriptor(proto1, key));
  }
  return result;
}
__name(joinPrototype, "joinPrototype");
function isObject(value) {
  return value && (typeof value === "object" || typeof value === "function");
}
__name(isObject, "isObject");
function getPropertyDescriptor(target, prop) {
  let proto = target;
  while (proto) {
    const desc = Reflect.getOwnPropertyDescriptor(proto, prop);
    if (desc) return desc;
    proto = Object.getPrototypeOf(proto);
  }
}
__name(getPropertyDescriptor, "getPropertyDescriptor");
function getTraceable(ctx, value) {
  if (!isObject(value)) return value;
  if (Object.hasOwn(value, symbols.shadow)) {
    return Object.getPrototypeOf(value);
  }
  const tracker = value[symbols.tracker];
  if (!tracker) return value;
  return createTraceable(ctx, value, tracker);
}
__name(getTraceable, "getTraceable");
function withProps(target, props) {
  if (!props) return target;
  return new Proxy(target, {
    get: /* @__PURE__ */ __name((target2, prop, receiver) => {
      if (prop in props && prop !== "constructor") return Reflect.get(props, prop, receiver);
      return Reflect.get(target2, prop, receiver);
    }, "get"),
    set: /* @__PURE__ */ __name((target2, prop, value, receiver) => {
      if (prop in props && prop !== "constructor") return Reflect.set(props, prop, value, receiver);
      return Reflect.set(target2, prop, value, receiver);
    }, "set")
  });
}
__name(withProps, "withProps");
function withProp(target, prop, value) {
  return withProps(target, Object.defineProperty(/* @__PURE__ */ Object.create(null), prop, {
    value,
    writable: false
  }));
}
__name(withProp, "withProp");
function getUseSite(ctx) {
  return ctx[symbols.shadow] ? Object.getPrototypeOf(ctx) : ctx;
}
__name(getUseSite, "getUseSite");
function createShadow(useSite, target, property, receiver) {
  if (!property) return receiver;
  const value = getPropertyDescriptor(target, property)?.value;
  if (!value) return receiver;
  const defSite = value[symbols.shadow] ?? value;
  return withProp(receiver, property, useSite.extend({ [symbols.shadow]: defSite }));
}
__name(createShadow, "createShadow");
function createShadowMethod(ctx, value, outer, shadow) {
  return new Proxy(value, {
    apply: /* @__PURE__ */ __name((target, thisArg, args) => {
      if (thisArg === outer) thisArg = shadow;
      return getTraceable(ctx, Reflect.apply(target, thisArg, args));
    }, "apply")
  });
}
__name(createShadowMethod, "createShadowMethod");
function createTraceable(ctx, value, tracker) {
  const defSite = ctx[symbols.shadow] ?? ctx;
  const useSite = getUseSite(ctx);
  const proxy = new Proxy(value, {
    get: /* @__PURE__ */ __name((target, prop, receiver) => {
      if (prop === symbols.original) return target;
      if (prop === symbols.caller) return defSite;
      if (prop === tracker.property) return useSite;
      if (typeof prop === "symbol") {
        return Reflect.get(target, prop, receiver);
      }
      if (tracker.associate && useSite[symbols.services]["props"][`${tracker.associate}:${prop}`]) {
        return Reflect.get(ctx, `${tracker.associate}:${prop}`, withProp(ctx, symbols.receiver, receiver));
      }
      let shadow, innerValue;
      const desc = getPropertyDescriptor(target, prop);
      if (desc && "value" in desc) {
        innerValue = desc.value;
      } else {
        shadow = createShadow(useSite, target, tracker.property, receiver);
        innerValue = Reflect.get(target, prop, shadow);
      }
      const innerTracker = innerValue?.[symbols.tracker];
      if (innerTracker) {
        return createTraceable(useSite, innerValue, innerTracker);
      } else if (!tracker.noShadow && typeof innerValue === "function") {
        shadow ??= createShadow(useSite, target, tracker.property, receiver);
        return createShadowMethod(useSite, innerValue, receiver, shadow);
      } else {
        return innerValue;
      }
    }, "get"),
    set: /* @__PURE__ */ __name((target, prop, value2, receiver) => {
      if (prop === symbols.original) return false;
      if (prop === symbols.caller) return false;
      if (prop === tracker.property) return false;
      if (typeof prop === "symbol") {
        return Reflect.set(target, prop, value2, receiver);
      }
      if (tracker.associate && useSite[symbols.services]["props"][`${tracker.associate}:${prop}`]) {
        return Reflect.set(ctx, `${tracker.associate}:${prop}`, value2, withProp(ctx, symbols.receiver, receiver));
      }
      const shadow = createShadow(useSite, target, tracker.property, receiver);
      return Reflect.set(target, prop, value2, shadow);
    }, "set"),
    apply: /* @__PURE__ */ __name((target, thisArg, args) => {
      const receiver = tracker.noShadow ? proxy : createShadow(useSite, target, tracker.property, proxy);
      return applyTraceable(receiver, target, thisArg, args);
    }, "apply")
  });
  return proxy;
}
__name(createTraceable, "createTraceable");
function applyTraceable(proxy, value, thisArg, args) {
  if (!value[symbols.invoke]) return Reflect.apply(value, thisArg, args);
  return value[symbols.invoke].apply(proxy, args);
}
__name(applyTraceable, "applyTraceable");
function createCallable(name, proto, tracker) {
  const self = /* @__PURE__ */ __name(function(...args) {
    const proxy = createTraceable(self["ctx"], self, tracker);
    return Reflect.apply(proxy, this, args);
  }, "self");
  defineProperty(self, "name", name);
  return Object.setPrototypeOf(self, proto);
}
__name(createCallable, "createCallable");
function handleError(info, reason, getStack) {
  if (typeof reason?.stack !== "string") throw reason;
  const innerLines = info.error.stack.split("\n");
  const lines = reason.stack.split("\n");
  let index = lines.indexOf(innerLines[2]);
  if (index === -1) throw reason;
  index -= info.offset;
  while (index > 0) {
    if (!lines[index - 1].endsWith(" (<anonymous>)")) break;
    index -= 1;
  }
  lines.splice(index, Infinity, ...getStack());
  reason.stack = lines.join("\n");
  throw reason;
}
__name(handleError, "handleError");
function composeError(callback, getStack = buildStack()) {
  const info = { offset: 1, error: new Error() };
  try {
    const result = callback(info);
    if (isObject(result) && "then" in result) {
      return result.then(void 0, (reason) => handleError(info, reason, getStack));
    } else {
      return result;
    }
  } catch (reason) {
    handleError(info, reason, getStack);
  }
}
__name(composeError, "composeError");
function formatError(reason, getStack) {
  if (typeof reason?.stack === "string") return reason;
  const error = new Error(typeof reason === "symbol" ? reason.toString() : reason);
  const lines = error.stack.split("\n");
  lines.splice(1, Infinity, ...getStack());
  error.stack = lines.join("\n");
  return error;
}
__name(formatError, "formatError");
function createSuppressedError() {
  const data = /* @__PURE__ */ __name((value) => ({
    value,
    writable: true,
    configurable: true,
    enumerable: false
  }), "data");
  function SuppressedError3(error, suppressed, message) {
    const result = Reflect.construct(Error, [message], new.target ?? SuppressedError3);
    return Object.defineProperties(result, {
      error: data(error),
      suppressed: data(suppressed)
    });
  }
  __name(SuppressedError3, "SuppressedError");
  Object.setPrototypeOf(SuppressedError3, Error);
  Object.setPrototypeOf(SuppressedError3.prototype, Error.prototype);
  Object.defineProperties(SuppressedError3.prototype, {
    name: data("SuppressedError"),
    message: data("")
  });
  Object.defineProperty(SuppressedError3, "prototype", { writable: false });
  return SuppressedError3;
}
__name(createSuppressedError, "createSuppressedError");
var SuppressedError2 = globalThis.SuppressedError ?? createSuppressedError();
function buildStack(offset = 0) {
  const outerError = new Error();
  return () => outerError.stack.split("\n").slice(3 + offset);
}
__name(buildStack, "buildStack");
function aggregate(name, errors) {
  if (!errors.length) return;
  const label = typeof name === "symbol" ? String(name) : `"${name}"`;
  throw new AggregateError(errors, `one or more listeners of event ${label} failed`);
}
__name(aggregate, "aggregate");
var EventEmitter = class {
  /**
   * Create an `EventEmitter` scoped to `ctx`.
   * @expandType EventEmitter.Options section
   */
  constructor(ctx, options = {}) {
    this.ctx = ctx;
    this.options = options;
    defineProperty(this, symbols.tracker, {
      property: "ctx",
      noShadow: true
    });
    this.ctx = getUseSite(ctx);
  }
  ctx;
  options;
  static {
    __name(this, "EventEmitter");
  }
  _hooks = /* @__PURE__ */ Object.create(null);
  /**
   * Define `methods` on `proto`, each forwarding to the emitter held in `property` of the receiver.
   * Throws if `proto` already defines one of `methods`.
   * @experimental
   * @expandType EventEmitter.Method
   */
  static mixin(proto, property, methods) {
    for (const key of methods) {
      if (key in proto) throw new Error(`property "${key}" is already defined on the prototype`);
      defineProperty(proto, key, function(...args) {
        return this[property][key](...args);
      });
    }
  }
  _resolve(args) {
    const thisArg = typeof args[0] === "object" || typeof args[0] === "function" ? args.shift() : null;
    const name = args.shift();
    const filter = thisArg?.[symbols.filter];
    const hooks = (this._hooks[name] || []).filter((hook) => hook.global || !filter || filter.call(thisArg, hook.ctx));
    return [thisArg, hooks, name];
  }
  emit(...args) {
    const [thisArg, hooks, name] = this._resolve(args);
    const errors = [];
    for (const hook of hooks) {
      if (hook.removed) continue;
      try {
        const result = Reflect.apply(hook.callback, thisArg, args);
        if (isObject(result)) {
          Promise.resolve(result).catch((error) => hook.ctx[symbols.components]._reportError(hook.ctx.fiber, error));
        }
      } catch (error) {
        errors.push(error);
      }
    }
    aggregate(name, errors);
  }
  async emitAsync(...args) {
    const [thisArg, hooks, name] = this._resolve(args);
    const results = await Promise.allSettled(hooks.map(async (hook) => {
      if (!hook.removed) return Reflect.apply(hook.callback, thisArg, args);
    }));
    const errors = results.filter((result) => result.status === "rejected");
    aggregate(name, errors.map((error) => error.reason));
  }
  bail(...args) {
    const [thisArg, hooks] = this._resolve(args);
    for (const hook of hooks) {
      if (hook.removed) continue;
      const result = Reflect.apply(hook.callback, thisArg, args);
      if (!isNullable(result)) return result;
    }
  }
  async bailAsync(...args) {
    const [thisArg, hooks] = this._resolve(args);
    for (const hook of hooks) {
      if (hook.removed) continue;
      const result = await Reflect.apply(hook.callback, thisArg, args);
      if (!isNullable(result)) return result;
    }
  }
  cascade(...args) {
    const [thisArg, hooks] = this._resolve(args);
    const inner = args.pop();
    let index = 0;
    const dispatch = /* @__PURE__ */ __name(() => {
      while (hooks[index]?.removed) index++;
      const hook = hooks[index++];
      if (!hook) return inner();
      let called = false;
      const next = /* @__PURE__ */ __name(() => {
        if (called) throw new Error("next() called multiple times");
        called = true;
        return dispatch();
      }, "next");
      return Reflect.apply(hook.callback, thisArg, [...args, next]);
    }, "dispatch");
    return dispatch();
  }
  parallel(...args) {
    return Reflect.apply(this.emitAsync, this, args);
  }
  serial(...args) {
    return Reflect.apply(this.bailAsync, this, args);
  }
  waterfall(...args) {
    return Reflect.apply(this.cascade, this, args);
  }
  _register(label, name, callback, options) {
    const method = options.prepend ? "unshift" : "push";
    return this.ctx.fiber.effect(() => {
      const hooks = this._hooks[name] ??= [];
      const hook = { ctx: this.ctx, callback, ...options };
      hooks[method](hook);
      return () => this._unregister(name, hook);
    }, label);
  }
  _unregister(name, hook) {
    hook.removed = true;
    const hooks = this._hooks[name];
    if (!hooks) return;
    const index = hooks.indexOf(hook);
    if (index >= 0) {
      hooks.splice(index, 1);
      if (!hooks.length) delete this._hooks[name];
      return true;
    }
  }
  on(name, listener, options = {}) {
    this.ctx.fiber.assertLive();
    listener = this.ctx[symbols.services]._bind(listener);
    const label = `${this.options.label ?? "ctx"}.on(${typeof name === "symbol" ? name.toString() : JSON.stringify(name)})`;
    const next = /* @__PURE__ */ __name((callback = listener, _options = options) => this._register(label, name, callback, _options), "next");
    if (!this.options.register) return next();
    return this.options.register.call(this.ctx, name, listener, options, next);
  }
  once(name, listener, options) {
    let called = false;
    let registering = true;
    const dispose = this.on(name, function(...args) {
      if (called) return;
      called = true;
      if (!registering) dispose();
      return listener.apply(this, args);
    }, options);
    registering = false;
    if (called) dispose();
    return dispose;
  }
};
var forwarded = {
  "internal/update": ["fiber", "update"],
  "internal/fiber": [symbols.components, "fiber"],
  "internal/replace": [symbols.components, "replace"],
  "internal/status": [symbols.components, "status"],
  "internal/get": [symbols.services, "get"],
  "internal/set": [symbols.services, "set"],
  "internal/service": [symbols.services, "service"]
};
function forwardInternal(name, listener, options, next) {
  if (typeof name !== "string" || !Object.hasOwn(forwarded, name)) return next();
  const [host, event] = forwarded[name];
  return this[host].on(event, listener, options);
}
__name(forwardInternal, "forwardInternal");
function enhanceAccessError(placeholder) {
  const error = new Error(placeholder.message);
  const lines = error.stack.split("\n");
  lines.splice(0, 3, `Error: ${error.message}`);
  error.stack = lines.join("\n");
  return error;
}
__name(enhanceAccessError, "enhanceAccessError");
function createAccessError(message) {
  const error = Object.create(Error.prototype);
  error.message = message;
  return error;
}
__name(createAccessError, "createAccessError");
var RESERVED_WORDS = ["prototype", "then"];
var INTERNAL_SERVICES = [symbols.events, symbols.services, symbols.components];
function isSpecialProperty(prop) {
  return typeof prop === "symbol" || RESERVED_WORDS.includes(prop) || parseInt(prop).toString() === prop || prop.startsWith("_");
}
__name(isSpecialProperty, "isSpecialProperty");
var NamespaceHandler = class {
  constructor(ctx, prefix) {
    this.ctx = ctx;
    this.prefix = prefix;
  }
  ctx;
  prefix;
  static {
    __name(this, "NamespaceHandler");
  }
  get(target, prop) {
    if (prop === symbols.original) return target;
    if (isSpecialProperty(prop)) return Reflect.get(target, prop);
    return Reflect.get(this.ctx, this.prefix + prop);
  }
  set(target, prop, value) {
    if (isSpecialProperty(prop)) return false;
    return Reflect.set(this.ctx, this.prefix + prop, value);
  }
  has(target, prop) {
    if (isSpecialProperty(prop)) return Reflect.has(target, prop);
    return Reflect.has(this.ctx, this.prefix + prop);
  }
};
function locate(ctx, name) {
  const key = ctx[symbols.isolate][name];
  let table = ctx[symbols.isolate];
  let fiber = ctx.fiber;
  while (true) {
    let impl;
    for (const provision of fiber["_provisions"]) {
      if (provision.name === name && provision.ctx[symbols.isolate][name] === key) impl = provision;
    }
    if (impl) return { impl };
    while (table !== fiber.ctx[symbols.isolate]) {
      if (!table || Object.hasOwn(table, name)) return;
      table = Object.getPrototypeOf(table);
    }
    const committed = fiber["_committed"];
    if (name in (committed ?? fiber.inject)) return { fiber, impl: committed?.[name] };
    if (!fiber.runtime) return;
    fiber = fiber.parent.fiber;
  }
}
__name(locate, "locate");
var ServiceRegistry = class {
  /** @internal */
  constructor(ctx) {
    this.ctx = ctx;
    defineProperty(this, symbols.tracker, {
      property: "ctx",
      noShadow: true
    });
    this._events = new EventEmitter(ctx, { label: "ctx[Context.services]" });
    this.mixin(symbols.services, ["get", "set", "provide"]);
    this.mixin("fiber", ["runtime", "effect"]);
    this.mixin(symbols.components, ["inject", "use", "plugin"]);
    this.mixin(symbols.events, ["on", "once", "emit", "parallel", "bail", "serial", "waterfall"]);
  }
  ctx;
  static {
    __name(this, "ServiceRegistry");
  }
  /**
   * Proxy traps implementing property resolution on `Context`.
   * @internal
   */
  static _handler = {
    get: /* @__PURE__ */ __name((target, prop, ctx) => {
      if (INTERNAL_SERVICES.includes(prop)) {
        return getTraceable(ctx, Reflect.get(target, prop, ctx));
      }
      if (isSpecialProperty(prop)) {
        return Reflect.get(target, prop, ctx);
      }
      if (Reflect.has(target, prop)) {
        return getTraceable(ctx, Reflect.get(target, prop, ctx));
      }
      const error = createAccessError(`cannot get property "${prop}" without inject`);
      try {
        const def = target[symbols.services].props[prop];
        if (def?.type === "accessor") {
          return def.get.call(ctx, ctx[symbols.receiver], error);
        }
        const defSite = ctx[symbols.shadow] ?? ctx;
        if (!defSite.fiber.runtime) return getTraceable(ctx, ctx[symbols.services]._getImpl(prop, false)?.value);
        return target[symbols.services]["_events"].cascade("get", ctx, prop, error, () => {
          const result = locate(defSite, prop);
          if (!result) throw error;
          if (result.impl) return getTraceable(ctx, result.impl.value);
          error.message = `cannot get required service "${prop}" in inactive context`;
          throw error;
        });
      } catch (e) {
        throw e === error ? enhanceAccessError(e) : e;
      }
    }, "get"),
    set: /* @__PURE__ */ __name((target, prop, value, ctx) => {
      if (isSpecialProperty(prop)) {
        return Reflect.set(target, prop, value, ctx);
      }
      const error = createAccessError(`cannot set property "${prop}" without provide`);
      const def = target[symbols.services].props[prop];
      if (!def) {
        if (!ctx.fiber.runtime) return Reflect.set(target, prop, value, ctx);
        throw enhanceAccessError(error);
      }
      try {
        if (def.type === "accessor") {
          if (!def.set) return false;
          return def.set.call(ctx, value, ctx[symbols.receiver], error);
        }
        return target[symbols.services]["_events"].cascade("set", ctx, prop, value, error, () => {
          return ctx[symbols.services].set(prop, value);
        });
      } catch (e) {
        throw e === error ? enhanceAccessError(e) : e;
      }
    }, "set"),
    has: /* @__PURE__ */ __name((target, prop) => {
      if (isSpecialProperty(prop)) {
        return Reflect.has(target, prop);
      }
      if (Reflect.has(target, prop)) return true;
      return !!target[symbols.services].props[prop];
    }, "has")
  };
  /**
   * Map from isolation realm symbols to active service implementation records.
   * @experimental
   * @hidden
   */
  store = /* @__PURE__ */ Object.create(null);
  props = /* @__PURE__ */ Object.create(null);
  /** Registered fibers indexed by their declared service names. */
  _dependents = /* @__PURE__ */ Object.create(null);
  _events;
  static {
    EventEmitter.mixin(this.prototype, "_events", ["on"]);
  }
  get(name) {
    const impl = this._getImpl(name, false);
    if (!impl) return;
    const defSite = this[symbols.caller] ?? this.ctx;
    if (!impl.ctx.fiber.isReady) {
      if (locate(defSite, name)?.impl !== impl) return;
    }
    const ctx = defSite === this.ctx ? this.ctx : this.ctx.extend({ [symbols.shadow]: defSite });
    return getTraceable(ctx, impl.value);
  }
  /** Look up the `Impl` record for `name` in the current isolation realm. */
  _getImpl(name, strict = true) {
    const key = this.ctx[symbols.isolate][name];
    const impl = key && this.store[key];
    if (!impl) return;
    if (strict && !impl.ctx.fiber.isReady) return;
    return impl;
  }
  set(name, value) {
    const key = this.ctx[symbols.isolate][name];
    const impl = this.store[key];
    if (!impl) {
      throw new Error(`cannot set property "${name}" without provide`);
    }
    if (impl.ctx.fiber !== this.ctx.fiber) {
      throw new Error(`cannot set property "${name}" in multiple fibers`);
    }
    impl.value = value;
    return true;
  }
  provide(name, value, check) {
    return this.ctx.fiber.effect(() => {
      if (!this.props[name]) {
        this.props[name] ??= { type: "service" };
      } else if (this.props[name].type !== "service") {
        throw new Error(`property "${name}" is already declared as ${this.props[name].type}`);
      }
      this.props[name] = { type: "service" };
      this.ctx[symbols.root][symbols.isolate][name] ??= Symbol(name);
      const key = this.ctx[symbols.isolate][name];
      const impl = { name, value, ctx: this.ctx, check, isolate: key, dependents: /* @__PURE__ */ new Set() };
      if (this.store[key]) {
        throw new Error(`service "${name}" has been registered at <${this.store[key].ctx.fiber.name}>`);
      }
      this.store[key] = impl;
      this.ctx.fiber["_provisions"].add(impl);
      if (this.ctx.fiber.isReady) {
        this.notify([name]);
      }
      return async () => {
        if (this.store[impl.isolate] === impl) delete this.store[impl.isolate];
        this.ctx.isolate(name, impl.isolate)[symbols.services].notify([name]);
        await new Promise((resolve) => {
          impl.release = resolve;
          if (!impl.dependents.size) resolve();
        });
        impl.release = void 0;
        this.ctx.fiber["_provisions"].delete(impl);
      };
    }, `ctx.provide(${JSON.stringify(name)})`);
  }
  /**
   * Re-evaluate fibers depending on `names` within isolation realms matching `filter`.
   * @experimental
   */
  notify(names, filter = (ctx, name) => ctx[symbols.isolate][name] === this.ctx[symbols.isolate][name]) {
    const fibers = /* @__PURE__ */ new Set();
    for (const name of names) {
      for (const fiber of this._dependents[name] ?? []) fibers.add(fiber);
    }
    for (const fiber of fibers) {
      fiber._notify(names, filter);
    }
    for (const name of names) {
      const self = Object.create(this.ctx);
      self[symbols.filter] = (target) => filter(target, name);
      try {
        this._events.emit(self, "service", name, this._getImpl(name, false)?.value);
      } catch (error) {
        this.ctx[symbols.components]._reportError(this.ctx.fiber, error);
      }
    }
  }
  /** @internal */
  _track(fiber, name) {
    (this._dependents[name] ??= /* @__PURE__ */ new Set()).add(fiber);
  }
  /** @internal */
  _untrack(fiber, name) {
    const fibers = this._dependents[name];
    if (fibers?.delete(fiber) && !fibers.size) {
      delete this._dependents[name];
    }
  }
  /**
   * Define a computed context property backed by `get` and optional `set` hooks.
   * Throws if `name` is already declared.
   * @experimental
   * @hidden
   */
  accessor(name, options) {
    return this.ctx.fiber.effect(() => {
      if (name in this.props) {
        throw new Error(`property "${name}" is already declared as ${this.props[name].type}`);
      }
      this.props[name] = { type: "accessor", ...options };
      return () => delete this.props[name];
    }, `ctx.accessor(${JSON.stringify(name)})`);
  }
  /**
   * Expose `name:key` as `ctx[name][key]` in the accessing context.
   * @experimental
   * @hidden
   */
  namespace(name) {
    const target = Object.freeze(/* @__PURE__ */ Object.create(null));
    const prefix = name + ":";
    return this.accessor(name, {
      get() {
        return new Proxy(target, new NamespaceHandler(this, prefix));
      }
    });
  }
  mixin(source, mixins) {
    const self = this;
    return this.ctx.fiber.effect(function* () {
      const entries = Array.isArray(mixins) ? mixins.map((key) => [key, key]) : Object.entries(mixins);
      const getTarget = /* @__PURE__ */ __name((ctx, error) => {
        return ctx[source];
      }, "getTarget");
      for (const [key, value] of entries) {
        yield self.accessor(value, {
          get(receiver, error) {
            const service = getTarget(this, error);
            if (isNullable(service)) return service;
            const mixin = receiver ? withProps(receiver, service) : service;
            const value2 = Reflect.get(service, key, mixin);
            if (typeof value2 !== "function") return value2;
            return value2.bind(mixin ?? service);
          },
          set(value2, receiver, error) {
            const service = getTarget(this, error);
            const mixin = receiver ? withProps(receiver, service) : service;
            return Reflect.set(service, key, value2, mixin);
          }
        });
      }
    }, `ctx.mixin(${typeof source === "symbol" ? source.toString() : JSON.stringify(source)})`);
  }
  trace(value) {
    return getTraceable(this.ctx, value);
  }
  /** @internal */
  _bind(callback) {
    return new Proxy(callback, {
      apply: /* @__PURE__ */ __name((target, thisArg, args) => {
        return Reflect.apply(target, this.trace(thisArg), args.map((arg) => this.trace(arg)));
      }, "apply"),
      construct: /* @__PURE__ */ __name((target, args, newTarget) => {
        return Reflect.construct(target, args.map((arg) => this.trace(arg)), newTarget);
      }, "construct")
    });
  }
};
var FiberState = /* @__PURE__ */ ((FiberState3) => {
  FiberState3["PENDING"] = "PENDING";
  FiberState3["VALIDATING"] = "VALIDATING";
  FiberState3["LOADING"] = "LOADING";
  FiberState3["ACTIVE"] = "ACTIVE";
  FiberState3["UPDATING"] = "UPDATING";
  FiberState3["UNLOADING"] = "UNLOADING";
  FiberState3["FAILED"] = "FAILED";
  FiberState3["DISPOSED"] = "DISPOSED";
  return FiberState3;
})(FiberState || {});
function createUpdate(raw) {
  const update = {
    ...Promise.withResolvers(),
    validation: { status: "pending", raw }
  };
  update.promise.catch(() => {
  });
  return update;
}
__name(createUpdate, "createUpdate");
function defineError(prototype, name) {
  const key = Symbol.for(name);
  Object.defineProperties(prototype, {
    name: { value: name, writable: true, configurable: true },
    [key]: { value: true }
  });
  return (error) => !!error?.[key];
}
__name(defineError, "defineError");
var FiberError = class _FiberError extends Error {
  /** @hidden */
  constructor(code, message = _FiberError.messages[code], missing) {
    super(missing ? `${message}: missing ${missing.join(", ")}` : message);
    this.code = code;
    this.missing = missing;
  }
  code;
  missing;
  static {
    __name(this, "FiberError");
  }
  /** Test whether `error` is a `FiberError`, including across separate copies of Cordis. */
  static is = defineError(this.prototype, "FiberError");
};
((FiberError2) => {
  FiberError2.messages = {
    NOT_LIVE: "fiber is not live",
    DISPOSED: "fiber has been disposed",
    PENDING: "fiber is pending"
  };
})(FiberError || (FiberError = {}));
var UpdateSupersededError = class extends Error {
  static {
    __name(this, "UpdateSupersededError");
  }
  /** Test whether `error` is an `UpdateSupersededError`, including across separate copies of Cordis. */
  static is = defineError(this.prototype, "UpdateSupersededError");
  /** @hidden */
  constructor() {
    super("update superseded before it was accepted");
  }
};
function drain(disposables) {
  if (!disposables.length) return;
  let hasError = false;
  let error;
  const record = /* @__PURE__ */ __name((reason) => {
    if (hasError) {
      error = new SuppressedError2(reason, error, "An error was suppressed during disposal");
    } else {
      hasError = true;
      error = reason;
    }
  }, "record");
  const drainAsync = /* @__PURE__ */ __name(async (first) => {
    try {
      await first;
    } catch (reason) {
      record(reason);
    }
    while (disposables.length) {
      const dispose = disposables.pop();
      try {
        await dispose();
      } catch (reason) {
        record(reason);
      }
    }
    if (hasError) throw error;
  }, "drainAsync");
  while (disposables.length) {
    const dispose = disposables.pop();
    try {
      const result = dispose();
      if (isObject(result) && "then" in result) {
        return drainAsync(result);
      }
    } catch (reason) {
      record(reason);
    }
  }
  if (hasError) throw error;
}
__name(drain, "drain");
var Fiber = class {
  /**
   * @experimental
   * @hidden
   */
  constructor(parent, config, inject, runtime, options = {}) {
    this.parent = parent;
    this.runtime = runtime;
    this.options = options;
    const getStack = options.getStack ?? (() => []);
    if (runtime) {
      this._validation = { status: "pending", raw: config };
      this.id = parent[symbols.components]._allocateId();
      this.ctx = parent.extend({ fiber: this });
      this._events = new EventEmitter(this.ctx, { label: "ctx.fiber" });
      this._runner = {
        epoch: 0,
        getStack,
        execute: /* @__PURE__ */ __name(function(config2) {
          const { callback } = this.runtime;
          this._instance = void 0;
          if (isConstructor(callback)) {
            const instance = this._instance = new callback(this.ctx, config2);
            for (const hook of instance?.[symbols.initHooks] ?? []) {
              hook();
            }
            return instance?.[symbols.init]?.();
          } else {
            return callback(this.ctx, config2);
          }
        }, "execute")
      };
      this.dispose = parent.fiber.effect(() => {
        runtime.fibers.add(this);
        this._setInject(inject);
        this._callback(() => this.ctx[symbols.components]["_events"].emit("fiber", this));
        this._validateConfig();
        this._advanceInactive();
        return async () => {
          this._disposed = true;
          for (const update of this._pendingUpdates.splice(0)) {
            update.reject(new FiberError("DISPOSED"));
          }
          const runtime2 = this.runtime;
          runtime2.fibers.delete(this);
          for (const name in this._inject) {
            this.ctx[symbols.services]._untrack(this, name);
          }
          if (!runtime2.fibers.size) {
            this.ctx[symbols.components]._unregister(runtime2);
          }
          this._callback(() => this.ctx[symbols.components]["_events"].emit("fiber", this));
          this._bump();
          this._callback(this.options.dispose);
          while (this._inertia) {
            await this._inertia;
          }
          this._failure = void 0;
        };
      }, "ctx.use()");
    } else {
      this._validation = { status: "fulfilled", raw: config, value: config };
      this.id = 0;
      this.ctx = parent;
      this._events = new EventEmitter(this.ctx, { label: "ctx.fiber" });
      this._state = "ACTIVE";
      this._committed = this._staged;
      this._runner = {
        epoch: 0,
        getStack,
        execute: /* @__PURE__ */ __name(() => {
        }, "execute")
      };
      this.dispose = async () => {
        this.restart();
        await this;
      };
    }
  }
  parent;
  runtime;
  options;
  static {
    __name(this, "Fiber");
  }
  static {
    EventEmitter.mixin(this.prototype, "_events", ["on"]);
  }
  // Identity and registration
  /**
   * Unique identifier within the component registry, preserved across restarts and disposal.
   * @experimental
   */
  id;
  /** Context created for this fiber's component. */
  ctx;
  /** Dispose this fiber (or restart the root fiber) and resolve once teardown completes. */
  dispose;
  _events;
  // Lifecycle
  _disposed = false;
  _state = "PENDING";
  _inertia;
  _interrupt;
  _failure;
  _runner;
  _instance;
  // Configuration
  _validation;
  _pendingUpdates = [];
  // Injected services
  _inject = /* @__PURE__ */ Object.create(null);
  /** Available implementations of the declared services, shared with `_committed` until the first change. */
  _staged = /* @__PURE__ */ Object.create(null);
  /** Implementations held by this execution until its next commit or unload. */
  _committed;
  // Provided services
  _provisions = /* @__PURE__ */ new Set();
  _release;
  // Effects and tasks
  _disposables = /* @__PURE__ */ new Set();
  _effects = /* @__PURE__ */ new WeakMap();
  _controller;
  _tasks;
  /**
   * Raw configuration retained for the fiber. Assigning it does not validate or apply an update.
   * A component writing back a change must also update its validated configuration in place.
   * @experimental
   * @hidden
   */
  get config() {
    return this._validation.raw;
  }
  set config(value) {
    this._validation.raw = value;
  }
  /**
   * Display name inherited from the nearest named ancestor fiber, or `'root'`.
   * @experimental
   * @hidden
   */
  get name() {
    let fiber = this;
    do {
      if (fiber.runtime?.name) return fiber.runtime.name;
      fiber = fiber.parent.fiber;
    } while (fiber !== fiber.parent.fiber);
    return "root";
  }
  /**
   * Normalized dependency map from the names of required services to their interception metadata.
   * @experimental
   * @hidden
   */
  get inject() {
    return this._inject;
  }
  /**
   * Current lifecycle state of this fiber.
   * @see https://cordis.dev/guide/cordis/advanced/fiber#lifecycle
   */
  get state() {
    return this._state;
  }
  /**
   * Snapshot of the current lifecycle state of this fiber and its associated data:
   * - {@link FiberState.PENDING}: `missing` lists the required services that are currently unavailable;
   * - {@link FiberState.VALIDATING}, {@link FiberState.LOADING} and {@link FiberState.UNLOADING}: `inertia` is the promise for the current inertial phase ({@link Fiber.inertia});
   * - {@link FiberState.ACTIVE}: `value` is the instance of the current execution, if the component is a class;
   * - {@link FiberState.UPDATING}: both `value` and `inertia`, as defined above;
   * - {@link FiberState.FAILED}: `reason` is the failure;
   * - {@link FiberState.DISPOSED}: no further information.
   * @experimental
   * @expandType Snapshot
   * @expandType Settled
   * @expandType Inertial
   * @see https://cordis.dev/guide/cordis/advanced/fiber#settled-and-inertial-states
   */
  get snapshot() {
    const state = this._state;
    switch (state) {
      case "PENDING":
        return { state, missing: Object.keys(this._inject).filter((name) => !this._staged[name]) };
      case "VALIDATING":
      case "LOADING":
        return { state, inertia: this._inertia };
      case "ACTIVE":
        return { state, value: this._instance };
      case "UPDATING":
        return { state, value: this._instance, inertia: this._inertia };
      case "FAILED":
        return { state, reason: this._getFailure().reason };
      case "UNLOADING":
        return { state, inertia: this._inertia };
      case "DISPOSED":
        return { state };
    }
  }
  /**
   * Promise for the current inertial phase, or `undefined` when settled.
   * @experimental
   * @see https://cordis.dev/guide/cordis/advanced/fiber#settled-and-inertial-states
   */
  get inertia() {
    return this._inertia;
  }
  /**
   * Whether this fiber accepts new effects and tasks ({@link FiberState.LOADING},
   * {@link FiberState.ACTIVE} or {@link FiberState.UPDATING}).
   * @see https://cordis.dev/guide/cordis/advanced/fiber#liveness-and-readiness
   */
  get isLive() {
    return this._state === "LOADING" || this._state === "ACTIVE" || this._state === "UPDATING";
  }
  /**
   * Whether this fiber provides its services ({@link FiberState.ACTIVE} or {@link FiberState.UPDATING}).
   * @see https://cordis.dev/guide/cordis/advanced/fiber#liveness-and-readiness
   */
  get isReady() {
    return this._state === "ACTIVE" || this._state === "UPDATING";
  }
  /**
   * Whether this fiber has been disposed. Set immediately when disposal starts,
   * before {@link Fiber.state} reaches {@link FiberState.DISPOSED}.
   */
  get isDisposed() {
    return this._disposed;
  }
  /**
   * Throw a {@link FiberError} with code `NOT_LIVE` if this fiber is not live.
   * @experimental
   */
  assertLive() {
    if (this.isLive) return;
    throw new FiberError("NOT_LIVE");
  }
  /**
   * Wait for all inertial phases to finish and return the settled snapshot.
   * Does not wait for missing services, even if configuration validation is still running.
   * Unlike {@link Fiber.then}, resolves to the snapshot in every settled state.
   * @experimental
   * @see https://cordis.dev/guide/cordis/advanced/fiber#settled-and-inertial-states
   */
  async settle() {
    while (this._inertia) {
      await this._inertia;
    }
    return this.snapshot;
  }
  /**
   * Wait until the fiber settles, then call:
   * - `onFulfilled` with the class instance or `undefined` for a non-class component if {@link FiberState.ACTIVE};
   * - `onRejected` with the original reason if {@link FiberState.FAILED};
   * - `onRejected` with a {@link FiberError} with code `PENDING` if {@link FiberState.PENDING};
   * - `onRejected` with a {@link FiberError} with code `DISPOSED` if {@link FiberState.DISPOSED}.
   *
   * Unlike a `Promise`, `onFulfilled` receives a thenable instance as is without unwrapping it;
   * `await fiber` and {@link Fiber.then} without `onFulfilled` still unwrap it through `Promise` resolution.
   * @see https://cordis.dev/guide/cordis/advanced/fiber#settled-and-inertial-states
   */
  then(onFulfilled, onRejected) {
    return this.settle().then((settled) => {
      if (settled.state === "ACTIVE") {
        return onFulfilled ? onFulfilled(settled.value) : settled.value;
      }
      const reason = settled.state === "FAILED" ? settled.reason : settled.state === "PENDING" ? new FiberError("PENDING", void 0, settled.missing) : new FiberError("DISPOSED");
      if (!onRejected) throw reason;
      return onRejected(reason);
    });
  }
  /**
   * Schedule a reload of this fiber with its current configuration.
   * Throws a {@link FiberError} with code `DISPOSED` if disposed.
   * @experimental
   */
  restart() {
    const fiber = this.ctx.fiber;
    if (fiber._disposed) {
      throw new FiberError("DISPOSED");
    }
    fiber._failure = void 0;
    fiber._bump();
  }
  /**
   * Queue a configuration update for this fiber and return a promise that
   * settles when the update is accepted or rejected.
   *
   * - Requests are validated concurrently. The latest valid update supersedes earlier pending updates, which reject with an {@link UpdateSupersededError}.
   * - Rejects with a {@link FiberError} with code `DISPOSED` if the fiber is disposed before acceptance, or with any configuration validation error.
   * - Accepting an update dispatches the `update` event on an active fiber or reloads a failed fiber.
   * @experimental
   * @see https://cordis.dev/guide/cordis/advanced/fiber#triggering-an-update
   */
  update(config) {
    const fiber = this.ctx.fiber;
    const update = createUpdate(config);
    if (fiber._disposed) {
      update.reject(new FiberError("DISPOSED"));
      return update.promise;
    }
    fiber._pendingUpdates.push(update);
    fiber._validateUpdate(update);
    fiber._advance();
    return update.promise;
  }
  /**
   * Replace the dependency declaration of this fiber.
   * - If every required service still resolves to the implementation held by the current execution,
   *   the execution is kept and releases the removed services once its current load or update ends.
   * - Otherwise, the execution unloads, and the fiber loads again once all required services are available.
   *
   * A failed fiber remains failed. Throws a {@link FiberError} with code `DISPOSED` if disposed.
   * @experimental
   * @hidden
   */
  setInject(inject) {
    if (this._disposed) throw new FiberError("DISPOSED");
    this._setInject(Inject.resolve(inject));
    this._advance();
  }
  /** @internal */
  _replace(runtime, inject) {
    if (runtime !== this.runtime) {
      this.runtime.fibers.delete(this);
      runtime.fibers.add(this);
      this.runtime = runtime;
    }
    this._setInject(inject);
    this._callback(() => this.ctx[symbols.components]["_events"].emit("replace", this));
    this._validation = { status: "pending", raw: this.config };
    this._validateConfig();
    for (const update of this._pendingUpdates) {
      update.validation = { status: "pending", raw: update.validation.raw };
      this._validateUpdate(update);
    }
    this._failure = void 0;
    this._bump();
  }
  /** Invalidate the current execution and advance the lifecycle. */
  _bump() {
    const oldEpoch = this._runner.epoch++;
    this._advance(oldEpoch);
  }
  /** Only validation can be interrupted before the current phase completes. */
  _advance(epoch = this._runner.epoch) {
    if (this._inertia && !this._interrupt) return;
    if (this._committed) {
      this._advanceActive(epoch);
    } else {
      this._advanceInactive();
    }
  }
  /** Keep the same phase while the fiber is waiting for a configuration decision. */
  _enterValidating(state) {
    if (this._interrupt) return;
    this._updateState(() => {
      const { promise, resolve } = Promise.withResolvers();
      this._interrupt = resolve;
      this._inertia = promise;
      return state;
    });
  }
  _settle() {
    this._updateState(() => {
      this._inertia = void 0;
    });
  }
  /** Advance the lifecycle with an existing execution. */
  _advanceActive(epoch) {
    if (this._runner.epoch !== epoch || this._failure || !this._committable()) {
      this._updateState(() => {
        this._inertia = this._unload();
        return "UNLOADING";
      });
      return;
    }
    this._commit(this._staged);
    if (this._acceptUpdate()) {
      this._update();
    } else if (this._pendingUpdates.length) {
      this._enterValidating(
        "UPDATING"
        /* UPDATING */
      );
    } else {
      this._settle();
    }
  }
  /** Advance the lifecycle without an existing execution. */
  _advanceInactive() {
    if (this._acceptUpdate()) {
      this._failure = void 0;
    }
    const validation = this._validation;
    if (this._disposed || !this._committable()) {
      this._settle();
    } else if (this._pendingUpdates.length || validation.status === "pending") {
      this._enterValidating(
        "VALIDATING"
        /* VALIDATING */
      );
    } else if (this._failure || validation.status === "rejected") {
      this._settle();
    } else {
      this._commit(this._staged);
      this._updateState(() => {
        this._inertia = this._load(validation.value);
        return "LOADING";
      });
    }
  }
  _updateState(callback) {
    const oldState = this._state;
    const wasReady = this.isReady;
    const interrupt = this._interrupt;
    this._interrupt = void 0;
    this._state = callback() ?? this._getState();
    interrupt?.();
    if (oldState === this._state) return;
    this._callback(() => this.ctx[symbols.components]["_events"].emit("status", this, oldState));
    if (wasReady === this.isReady) return;
    for (const impl of this._provisions) {
      if (this.ctx[symbols.services].store[impl.isolate] !== impl) continue;
      this.ctx.isolate(impl.name, impl.isolate)[symbols.services].notify([impl.name]);
    }
  }
  _getFailure() {
    if (this._failure) return this._failure;
    if (this._validation.status === "rejected") return this._validation;
  }
  _getState() {
    if (this._disposed) return "DISPOSED";
    if (this._getFailure()) return "FAILED";
    if (this._committed) return "ACTIVE";
    return "PENDING";
  }
  async _load(config) {
    const oldEpoch = this._runner.epoch;
    try {
      await Promise.resolve();
      if (this._runner.epoch === oldEpoch && this.runtime) {
        let node;
        await this._execute(this._runner, (dispose) => {
          if (!node) {
            const children = [];
            node = this._registerEffect(() => drain(children), children, "apply");
          }
          this._collect(node.children, dispose);
        }, config);
      }
    } catch (reason) {
      this._reportError(formatError(reason, this._runner.getStack));
      if (this._runner.epoch === oldEpoch) {
        this._failure = { reason };
      }
    }
    this._advanceActive(oldEpoch);
  }
  async _unload() {
    this._instance = void 0;
    await Promise.resolve();
    const controller = this._controller;
    const tasks = this._tasks;
    this._controller = void 0;
    this._tasks = void 0;
    controller?.abort();
    while ([...this._provisions].some((impl) => impl.dependents.size)) {
      await new Promise((resolve) => this._release = resolve);
    }
    this._release = void 0;
    if (tasks) await Promise.allSettled(tasks);
    const disposables = [...this._disposables].reverse();
    this._disposables.clear();
    await Promise.all(disposables.map(async (dispose) => {
      try {
        await composeError(async (info) => {
          await Promise.resolve();
          info.error = new Error();
          await dispose();
        }, this._runner.getStack);
      } catch (reason) {
        this._reportError(formatError(reason, this._runner.getStack));
      }
    }));
    this._commit(void 0);
    this._advanceInactive();
  }
  /** Dispatch an accepted update to the current execution. */
  _update() {
    const result = this._validation;
    const epoch = this._runner.epoch;
    const phase = Promise.withResolvers();
    this._updateState(() => {
      this._inertia = phase.promise;
      return "UPDATING";
    });
    let task;
    try {
      task = Promise.resolve(this._events.cascade(this, "update", result.value, () => {
        if (this._runner.epoch === epoch) this._bump();
      }));
    } catch (error) {
      task = Promise.reject(error);
    }
    task.then(() => {
      this._advanceActive(epoch);
    }, (reason) => {
      this._reportError(formatError(reason, this._runner.getStack));
      if (this._runner.epoch === epoch) {
        this._failure = { reason };
      }
      this._advanceActive(epoch);
    }).catch((error) => {
      this._reportError(error);
    }).finally(phase.resolve);
  }
  /** Only the last request can win. Earlier successes remain available until then. */
  _acceptUpdate() {
    const queue = this._pendingUpdates;
    const update = queue.at(-1);
    if (update?.validation.status !== "fulfilled") return false;
    queue.pop();
    for (const earlier of queue.splice(0)) {
      earlier.reject(new UpdateSupersededError());
    }
    this._validation = update.validation;
    this._callback(this.options.commit, this.config);
    update.resolve();
    return true;
  }
  async _validateConfig() {
    const validation = this._validation;
    const result = await this._validateRaw(validation.raw);
    if (this._disposed || this._validation !== validation) return;
    this._validation = result;
    if (result.status === "rejected") {
      this._reportError(formatError(result.reason, this._runner.getStack));
    }
    this._advance();
  }
  async _validateUpdate(update) {
    const validation = update.validation;
    const result = await this._validateRaw(validation.raw);
    if (this._disposed || update.validation !== validation) return;
    const queue = this._pendingUpdates;
    const index = queue.indexOf(update);
    if (index < 0) return;
    if (result.status === "rejected") {
      queue.splice(index, 1);
      update.reject(result.reason);
    } else {
      update.validation = result;
    }
    this._advance();
  }
  async _validateRaw(raw) {
    try {
      if (!this.runtime) return { status: "fulfilled", raw, value: raw };
      const schema = this.runtime.Config;
      const validate = /* @__PURE__ */ __name(async (config) => {
        if (!schema) return config;
        const standard = schema["~standard"];
        if (typeof standard?.validate !== "function") {
          throw new TypeError("component Config must implement Standard Schema V1");
        }
        const result = await standard.validate(config);
        if (result.issues) throw new ValidationError(result.issues);
        return result.value;
      }, "validate");
      const value = await (this.options.config ? this.options.config.call(this, raw, validate) : validate(raw));
      return { status: "fulfilled", raw, value };
    } catch (reason) {
      return { status: "rejected", raw, reason };
    }
  }
  _setInject(inject) {
    const prevInject = this._inject;
    this._inject = inject;
    const services = this.ctx[symbols.services];
    for (const name in prevInject) {
      if (!(name in inject)) services._untrack(this, name);
    }
    this._staged = /* @__PURE__ */ Object.create(null);
    for (const name in inject) {
      if (!(name in prevInject)) services._track(this, name);
      this._stage(name);
    }
  }
  /** @internal */
  _notify(names, filter) {
    if (this._disposed) return;
    let changed = false;
    for (const name of names) {
      if (!(name in this._inject) || !filter(this.ctx, name)) continue;
      if (this._stage(name)) changed = true;
    }
    if (changed) this._advance();
  }
  _stage(name) {
    const impl = this._resolveImpl(name);
    if (impl === this._staged[name]) return false;
    if (this._staged === this._committed) {
      this._staged = Object.assign(/* @__PURE__ */ Object.create(null), this._staged);
    }
    const staged = this._staged;
    if (impl) {
      staged[name] = impl;
    } else {
      delete staged[name];
    }
    return true;
  }
  _resolveImpl(name) {
    const impl = this.ctx[symbols.services]["_getImpl"](name, true);
    if (!impl) return;
    try {
      if (impl.check && !impl.check.call(getTraceable(this.ctx, impl.value))) return;
    } catch (error) {
      impl.ctx[symbols.components]._reportError(impl.ctx.fiber, error);
      return;
    }
    return impl;
  }
  // An existing execution can only commit a subset of its current bindings.
  _committable() {
    if (this._staged === this._committed) return true;
    for (const name in this._inject) {
      const impl = this._staged[name];
      if (!impl || this._committed && this._committed[name] !== impl) return false;
    }
    return true;
  }
  _commit(next) {
    const prev = this._committed;
    if (prev === next) return;
    this._committed = next;
    for (const name in prev) {
      const impl = prev[name];
      if (next?.[name] === impl) continue;
      if (!impl.dependents.delete(this) || impl.dependents.size) continue;
      impl.release?.();
      impl.ctx.fiber._release?.();
    }
    if (prev) return;
    for (const name in next) {
      const impl = next[name];
      if (impl.ctx.fiber !== this) impl.dependents.add(this);
    }
  }
  effect(setup, label) {
    this.assertLive();
    const disposables = [];
    const dispose = /* @__PURE__ */ __name(() => drain(disposables), "dispose");
    const runner = {
      execute: setup,
      epoch: true,
      getStack: buildStack()
    };
    let task;
    try {
      task = this._execute(runner, (dispose2) => this._collect(disposables, dispose2));
    } catch (reason) {
      if (disposables.length) {
        const rollback = Promise.withResolvers();
        const wait = /* @__PURE__ */ __name(() => rollback.promise, "wait");
        this._disposables.add(wait);
        (async () => {
          try {
            const result = dispose();
            if (result) await result;
          } catch (error) {
            this._reportError(error);
          } finally {
            this._disposables.delete(wait);
            rollback.resolve();
          }
        })();
      }
      throw reason;
    }
    let teardown;
    const finalize = /* @__PURE__ */ __name(() => {
      this._disposables.delete(wrapper);
    }, "finalize");
    const run = /* @__PURE__ */ __name(() => {
      try {
        const result = dispose();
        if (result) return Promise.resolve(result).finally(finalize);
        finalize();
      } catch (reason) {
        finalize();
        throw reason;
      }
    }, "run");
    const settle = /* @__PURE__ */ __name(() => {
      if (!runner.epoch) return teardown;
      runner.epoch = false;
      return teardown = task ? task.then(run, run) : run();
    }, "settle");
    task?.catch(() => {
      if (runner.epoch) return settle();
    }).catch((error) => this._reportError(error));
    const wrapper = /* @__PURE__ */ __name((() => settle()), "wrapper");
    wrapper.then = (onFulfilled, onRejected) => {
      return Promise.resolve(task).then(() => settle).then(onFulfilled, onRejected);
    };
    const node = this._registerEffect(wrapper, disposables, label);
    this._effects.set(settle, node);
    return wrapper;
  }
  /**
   * Detach an effect disposer created by {@link Fiber.effect} from this fiber's
   * automatic disposal, leaving the caller responsible for calling it. Does not
   * remove the disposer from a component or enclosing effect that returned or
   * yielded it.
   * @experimental
   */
  leak(dispose) {
    const node = this._effects.get(dispose);
    if (node) this._disposables.delete(node.dispose);
  }
  /**
   * Return the diagnostic {@link EffectMetadata} trees of all effects currently registered on this fiber.
   * @experimental
   * @hidden
   */
  getEffects() {
    const collect = /* @__PURE__ */ __name((disposables) => {
      const result = [];
      for (const dispose of disposables) {
        const node = this._effects.get(dispose);
        if (!node) continue;
        result.push({
          label: node.label,
          children: collect(node.children)
        });
      }
      return result;
    }, "collect");
    return collect(this._disposables);
  }
  _execute(runner, collect, ...args) {
    const oldEpoch = runner.epoch;
    return composeError((info) => {
      const safeCollect = /* @__PURE__ */ __name((dispose) => {
        if (typeof dispose === "function") {
          collect(dispose);
        } else if (!isNullable(dispose)) {
          throw new TypeError("Invalid effect");
        }
      }, "safeCollect");
      const effect = runner.execute.call(this, ...args);
      if (typeof effect === "function") {
        return collect(effect);
      } else if (isNullable(effect)) {
      } else if (!isObject(effect)) {
        throw new TypeError("Invalid effect");
      } else if ("then" in effect) {
        return effect.then(safeCollect);
      } else if (Symbol.iterator in effect) {
        info.error = new Error();
        const iter = effect[Symbol.iterator]();
        while (true) {
          const result = iter.next();
          safeCollect(result.value);
          if (result.done) return;
        }
      } else if (Symbol.asyncIterator in effect) {
        const iter = effect[Symbol.asyncIterator]();
        return (async () => {
          await Promise.resolve();
          info.error = new Error();
          let done = false;
          try {
            while (runner.epoch === oldEpoch) {
              const result = await iter.next();
              done = !!result.done;
              safeCollect(result.value);
              if (done) return;
            }
          } finally {
            if (!done) await iter.return?.();
          }
        })();
      } else {
        throw new TypeError("Invalid effect");
      }
    }, runner.getStack);
  }
  _registerEffect(dispose, children, label) {
    this._disposables.add(dispose);
    const node = { label, dispose, children };
    this._effects.set(dispose, node);
    return node;
  }
  _collect(disposables, dispose) {
    this.leak(dispose);
    disposables.push(dispose);
  }
  /**
   * Abort signal for the current execution of this fiber, aborted as soon as the fiber starts unloading.
   * @experimental
   * @see https://cordis.dev/guide/cordis/advanced/fiber#abort-signal
   */
  get signal() {
    if (!this.isLive) return AbortSignal.abort();
    return (this._controller ??= new AbortController()).signal;
  }
  /**
   * Run `callback` as an active task on this fiber, delaying effect disposal during unloading until the task settles.
   * Throws a {@link FiberError} with code `NOT_LIVE` if the fiber is not live.
   * @experimental
   * @see https://cordis.dev/guide/cordis/advanced/fiber#tasks
   */
  task(callback) {
    this.assertLive();
    const tasks = this._tasks ??= /* @__PURE__ */ new Set();
    const promise = Promise.resolve(callback()).finally(() => tasks.delete(promise));
    tasks.add(promise);
    return promise;
  }
  /** Call a callback whose failure is only reported. */
  _callback(callback, ...args) {
    try {
      const result = callback?.apply(this, args);
      if (isObject(result)) Promise.resolve(result).catch((error) => this._reportError(error));
    } catch (error) {
      this._reportError(error);
    }
  }
  _reportError(error) {
    this.ctx[symbols.components]._reportError(this, error);
  }
};
function isApplicable(object) {
  return object && typeof object === "object" && typeof object.apply === "function";
}
__name(isApplicable, "isApplicable");
function Inject(name, config) {
  return function(value, decorator) {
    if (decorator.kind === "class") {
      if (!Object.hasOwn(value, "inject")) {
        defineProperty(value, "inject", Object.create(Object.getPrototypeOf(value).inject ?? null));
        defineProperty(value.inject, symbols.checkProto, true);
      }
      value.inject[name] = config;
    } else if (decorator.kind === "method") {
      const inject = (value[symbols.decorator] ??= {}).inject ??= /* @__PURE__ */ Object.create(null);
      inject[name] = config;
      decorator.addInitializer(function() {
        const property = this[symbols.tracker]?.property;
        (this[symbols.initHooks] ??= []).push(() => {
          this.ctx.inject(inject, (ctx) => {
            return value.call(property ? withProps(this, { [property]: ctx }) : this);
          });
        });
      });
    } else {
      throw new Error("@Inject() can only be used on class or class methods");
    }
  };
}
__name(Inject, "Inject");
((Inject2) => {
  function resolve(inject, result = /* @__PURE__ */ Object.create(null)) {
    if (!inject) return result;
    if (Array.isArray(inject)) {
      for (const name of inject) {
        result[name] = null;
      }
    } else if (Reflect.has(inject, symbols.checkProto)) {
      Object.assign(result, resolve(Object.getPrototypeOf(inject)));
      for (const name of Object.keys(inject)) {
        result[name] = inject[name] ?? null;
      }
    } else {
      for (const name of Object.keys(inject)) {
        result[name] = inject[name] ?? null;
      }
    }
    return result;
  }
  Inject2.resolve = resolve;
  __name(resolve, "resolve");
})(Inject || (Inject = {}));
var Component2;
((Component3) => {
  function define(component) {
    return component;
  }
  Component3.define = define;
  __name(define, "define");
})(Component2 || (Component2 = {}));
var ComponentRegistry = class {
  /** @internal */
  constructor(ctx) {
    this.ctx = ctx;
    defineProperty(this, symbols.tracker, {
      property: "ctx",
      noShadow: true
    });
    this._events = new EventEmitter(ctx, { label: "ctx[Context.components]" });
  }
  ctx;
  static {
    __name(this, "ComponentRegistry");
  }
  _counter = 0;
  _internal = /* @__PURE__ */ new Map();
  _aliases = /* @__PURE__ */ new WeakMap();
  _events;
  static {
    EventEmitter.mixin(this.prototype, "_events", ["on"]);
  }
  // Dispatch the `error` event without the error handling of `emit()`,
  // which would report a failure of a listener as another `error` event.
  /** @internal */
  _reportError(fiber, error) {
    const [, hooks] = this._events["_resolve"](["error"]);
    for (const hook of hooks) {
      if (hook.removed) continue;
      try {
        const result = hook.callback(fiber, error);
        if (isObject(result)) Promise.resolve(result).catch(() => {
        });
      } catch {
      }
    }
  }
  /** @internal */
  _allocateId() {
    return ++this._counter;
  }
  /**
   * Extract the identifying executable function from `component`.
   * @returns the executable function, or `undefined` if `component` is invalid.
   * @experimental
   * @hidden
   */
  resolve(component) {
    try {
      if (typeof component === "function") return component;
      if (isApplicable(component)) return component.apply;
    } catch {
    }
  }
  _forward(component) {
    let key = this.resolve(component);
    while (key) {
      const next = this._aliases.get(key);
      if (!next) return [key, component];
      component = next;
      key = this.resolve(next);
    }
  }
  _create(callback, component) {
    let name = component.name;
    if (name === "apply") name = void 0;
    const runtime = { name, callback, fibers: /* @__PURE__ */ new Set(), Config: component.Config };
    this._internal.set(callback, runtime);
    return runtime;
  }
  /**
   * Return the runtime record for `component` (following replacement aliases), or `undefined` if not registered.
   * @experimental
   * @hidden
   */
  get(component) {
    const key = this._forward(component)?.[0];
    return key && this._internal.get(key);
  }
  /**
   * Return whether `component` (or its replacement alias) has a registered runtime.
   * @experimental
   * @hidden
   */
  has(component) {
    const key = this._forward(component)?.[0];
    return !!key && this._internal.has(key);
  }
  /** @internal */
  _unregister(runtime) {
    this._internal.delete(runtime.callback);
  }
  /**
   * Replace `oldComponent` with `newComponent`.
   *
   * - Reassigns and restarts all registered fibers of `oldComponent` under `newComponent`.
   * - Redirects subsequent calls using `oldComponent` (such as `ctx.use(oldComponent)`) to `newComponent`.
   * @returns the fibers that were reassigned.
   * @experimental
   */
  replace(oldComponent, newComponent) {
    const source = this._forward(oldComponent);
    if (!source) throw new Error('invalid component, expect function or object with an "apply" method, received ' + typeof oldComponent);
    const key = this.resolve(newComponent);
    if (!key) throw new Error('invalid component, expect function or object with an "apply" method, received ' + typeof newComponent);
    this._aliases.delete(key);
    const [oldKey] = source;
    const runtime = this._internal.get(oldKey);
    let target = this._internal.get(key);
    if (oldKey !== key) {
      this._internal.delete(oldKey);
      this._aliases.set(oldKey, newComponent);
    }
    const fibers = runtime ? [...runtime.fibers] : [];
    if (!fibers.length) return fibers;
    target ??= this._create(key, newComponent);
    for (const fiber of fibers) {
      fiber._replace(target, Inject.resolve(newComponent.inject));
    }
    return fibers;
  }
  /**
   * Iterate the identifying callback functions of registered runtimes.
   * @experimental
   * @hidden
   */
  keys() {
    return this._internal.keys();
  }
  /**
   * Iterate the registered `Component.Runtime` records.
   * @experimental
   * @hidden
   */
  values() {
    return this._internal.values();
  }
  /**
   * Iterate `[callback, runtime]` pairs of registered runtimes.
   * @experimental
   * @hidden
   */
  entries() {
    return this._internal.entries();
  }
  /**
   * Invoke `callback` for each registered runtime and its identifying callback.
   * @experimental
   * @hidden
   */
  forEach(callback) {
    return this._internal.forEach(callback);
  }
  /**
   * Run `callback` as a child component whenever all services in `deps` are
   * available, unloading and re-running it when a dependency changes.
   * Shorthand for `ctx.use({ inject: deps, apply: callback })`.
   */
  inject(deps, callback) {
    return this.use({ inject: deps, apply: callback, name: callback.name });
  }
  plugin(component, config, options = {}) {
    const getStack = options.getStack ?? buildStack();
    return this.use(component, config, { ...options, getStack });
  }
  use(component, config, options = {}) {
    const getStack = options.getStack ?? buildStack();
    const forwarded2 = this._forward(component);
    if (!forwarded2) throw new Error('invalid component, expect function or object with an "apply" method, received ' + typeof component);
    this.ctx.fiber.assertLive();
    const [callback, target] = forwarded2;
    const runtime = this._internal.get(callback) ?? this._create(callback, target);
    return new Fiber(this.ctx, config, Inject.resolve(target.inject), runtime, { ...options, getStack });
  }
};
var Context = class _Context {
  static {
    __name(this, "Context");
  }
  /** Symbol key for the root context ({@linkcode ctx[Context.root]}). */
  static root = symbols.root;
  /**
   * Symbol key for a context's listener filter predicate consulted during event dispatch.
   * @experimental
   * @hidden
   */
  static filter = symbols.filter;
  /** Symbol key for the service isolation map ({@linkcode ctx[Context.isolate]}). */
  static isolate = symbols.isolate;
  /** Symbol key for the service interception map ({@linkcode ctx[Context.intercept]}). */
  static intercept = symbols.intercept;
  /**
   * Symbol key for the event bus ({@linkcode ctx[Context.events]}).
   * @experimental
   * @hidden
   */
  static events = symbols.events;
  /**
   * Symbol key for the service registry ({@linkcode ctx[Context.services]}).
   * @experimental
   */
  static services = symbols.services;
  /**
   * Symbol key for the component registry ({@linkcode ctx[Context.components]}).
   * @experimental
   */
  static components = symbols.components;
  /** Test whether `value` is a Cordis context. */
  static is(value) {
    return !!value?.[_Context.is];
  }
  static {
    _Context.is[Symbol.toPrimitive] = () => /* @__PURE__ */ Symbol.for("cordis.is");
    _Context.prototype[_Context.is] = true;
  }
  /** Create a root context. */
  constructor() {
    this[symbols.isolate] = /* @__PURE__ */ Object.create(null);
    this[symbols.intercept] = /* @__PURE__ */ Object.create(null);
    const self = new Proxy(this, ServiceRegistry._handler);
    this[symbols.root] = self;
    this.fiber = new Fiber(self, {}, /* @__PURE__ */ Object.create(null), null);
    this[symbols.services] = new ServiceRegistry(self);
    this[symbols.components] = new ComponentRegistry(self);
    this[symbols.events] = new EventEmitter(self, { register: forwardInternal });
    this[symbols.services].namespace("std");
    this.fiber["_disposables"].clear();
    return self;
  }
  /** @hidden */
  [/* @__PURE__ */ Symbol.for("nodejs.util.inspect.custom")]() {
    return `Context <${this.fiber.name}>`;
  }
  /**
   * Create a child context inheriting from this context with own properties of
   * `meta` shadowing inherited ones, without mutating the parent.
   */
  extend(meta = {}) {
    const shadow = Reflect.getOwnPropertyDescriptor(this, symbols.shadow)?.value;
    const self = Object.create(getTraceable(this, this));
    for (const prop of Reflect.ownKeys(meta)) {
      Object.defineProperty(self, prop, Reflect.getOwnPropertyDescriptor(meta, prop));
    }
    if (!shadow) return self;
    return Object.assign(Object.create(self), { [symbols.shadow]: shadow });
  }
  /**
   * Create a child context with an isolated realm for service `name`.
   *
   * - Reads, writes and provisions of `name` beneath the returned context resolve against `label` (a fresh unique symbol when omitted).
   * - Passing the same `label` to separate `isolate()` calls joins their realms.
   */
  isolate(name, label) {
    const shadow = Object.create(this[symbols.isolate]);
    shadow[name] = label ?? Symbol(name);
    return this.extend({ [symbols.isolate]: shadow });
  }
  intercept(name, config) {
    const intercept = Object.create(this[symbols.intercept]);
    intercept[name] = config;
    return this.extend({ [symbols.intercept]: intercept });
  }
};
var Service = class _Service {
  /** Register this instance as service `name` on `ctx`. */
  constructor(ctx, name) {
    this.ctx = ctx;
    let self = this;
    const tracker = {
      associate: name,
      property: "ctx"
    };
    if (self[symbols.invoke]) {
      self = createCallable(name, joinPrototype(Object.getPrototypeOf(this), Function.prototype), tracker);
    }
    self.ctx = ctx;
    self.name = name;
    defineProperty(self, symbols.tracker, tracker);
    self.ctx[symbols.services].provide(name, self, this[symbols.check]);
    return self;
  }
  ctx;
  static {
    __name(this, "Service");
  }
  /** Symbol key for an optional instance method run after class construction; its return value is collected as an effect. */
  static init = symbols.init;
  /**
   * Symbol key for an optional availability predicate evaluated in a dependent's context before admitting it.
   * @experimental
   */
  static check = symbols.check;
  /**
   * Symbol key for the call body of a callable service.
   * @experimental
   */
  static invoke = symbols.invoke;
  /**
   * Symbol key carrying the phantom intercept-metadata type parameter `T`.
   * @experimental
   */
  static metadata = symbols.metadata;
  /**
   * Symbol key for the protected helper that derives an extended service instance.
   * @experimental
   */
  static extend = symbols.extend;
  /**
   * Symbol key for context-tracing metadata attached to tracked objects.
   * @experimental
   * @hidden
   */
  static tracker = symbols.tracker;
  /**
   * Symbol key for the hook that merges intercept metadata values.
   * @experimental
   */
  static mergeIntercept = symbols.mergeIntercept;
  /**
   * Symbol key for the helper that resolves effective intercept metadata for the current caller.
   * @experimental
   */
  static resolveIntercept = symbols.resolveIntercept;
  /** The service name under which this instance is registered. */
  name;
  /**
   * Default event filter matching contexts in the same isolation realm for this service.
   * @experimental
   * @hidden
   */
  [symbols.filter](ctx) {
    return ctx[symbols.isolate][this.name] === this.ctx[symbols.isolate][this.name];
  }
  /**
   * Derive an instance inheriting from this service with `props` assigned, preserving callability when `[Service.invoke]` is defined.
   * @experimental
   */
  [symbols.extend](props) {
    let self;
    if (this[_Service.invoke]) {
      self = createCallable(this.name, this, this[symbols.tracker]);
    } else {
      self = Object.create(this);
    }
    return Object.assign(self, props);
  }
  /**
   * Merge intercept metadata values ordered from lowest to highest precedence.
   * Defaults to a shallow `Object.assign`.
   * @experimental
   */
  [symbols.mergeIntercept](...values) {
    return Object.assign({}, ...values);
  }
  /**
   * Resolve the effective intercept metadata for the current caller by combining
   * the admitting fiber's `inject` metadata and ancestor {@linkcode Context#intercept}
   * entries through {@linkcode Service.mergeIntercept | [Service.mergeIntercept]}.
   * @experimental
   */
  [symbols.resolveIntercept]() {
    const values = [];
    let intercept = this.ctx[Context.intercept];
    while (this.name in intercept) {
      if (Object.hasOwn(intercept, this.name)) {
        values.unshift(intercept[this.name]);
      }
      intercept = Object.getPrototypeOf(intercept);
    }
    const value = locate(this[symbols.caller] ?? this.ctx, this.name)?.fiber?.inject[this.name];
    if (!isNullable(value)) values.unshift(value);
    const merge = this[symbols.mergeIntercept] ?? _Service.prototype[symbols.mergeIntercept];
    return merge.apply(this, values);
  }
  /** @hidden */
  static [Symbol.hasInstance](instance) {
    if (!instance) return false;
    let constructor = instance.constructor;
    while (constructor) {
      constructor = constructor.prototype?.constructor;
      if (constructor === this) return true;
      constructor &&= Object.getPrototypeOf(constructor);
    }
    return false;
  }
};
export {
  Component2 as Component,
  ComponentRegistry,
  Context,
  EventEmitter,
  Fiber,
  FiberError,
  FiberState,
  Inject,
  Service,
  ServiceRegistry,
  SuppressedError2 as SuppressedError,
  UpdateSupersededError,
  ValidationError,
  buildStack,
  composeError,
  createCallable,
  formatError,
  forwardInternal,
  getPropertyDescriptor,
  getTraceable,
  getUseSite,
  isConstructor,
  isObject,
  joinPrototype,
  locate,
  symbols,
  withProps
};

# PalmyLang Language Guide

PalmyLang (`.palmy` files) is a Python-like backend language by Palmy Flask.
It runs on a TypeScript/Node.js interpreter — no Python involved.

Run a program:

```bash
palmy run Misc/examples/hello.palmy
palmy check Misc/examples/server.palmy   # syntax check only
palmy repl                          # interactive shell
```

## Variables and math

```palmy
name = "Ji"
price = 42000
price += 500
print(price * 2)     # 85000
print(7 / 2)         # 3.5
print(7 // 2)        # 3   (floor division)
print(7 % 3)         # 1   (remainder)
print(2 ** 10)       # 1024
print(price > 40000 and name == "Ji")   # True
```

Values: numbers, strings (`"..."` or `'...'`), `True`, `False`, `None`,
lists, dicts, functions. Comments start with `#`. Blocks are indented,
exactly like Python.

## Strings and f-strings

```palmy
truck = "F-150"
print(f"My truck is a {truck}")
print(truck.upper())          # F-150
print("a,b,c".split(","))     # ['a', 'b', 'c']
print(", ".join(["a", "b"]))  # a, b
```

## Lists and dicts

```palmy
trucks = ["F-150", "Ram 1500"]
trucks.append("Silverado")
print(trucks[0])       # F-150
print(trucks[-1])      # Silverado
print(trucks[0:2])     # ['F-150', 'Ram 1500']
print(len(trucks))     # 3

info = {"name": "F-150", "price": 42000}
info["year"] = 2026
print(info["price"])            # 42000
print(info.get("color", "?"))   # ?
print(info.keys())              # ['name', 'price', 'year']
```

## If / elif / else

```palmy
score = 85
if score >= 90:
    print("A")
elif score >= 80:
    print("B")
else:
    print("C")
```

## Loops

```palmy
for truck in trucks:
    print(truck)

for i in range(5):        # 0 1 2 3 4
    print(i)

n = 3
while n > 0:
    print(n)
    n -= 1
```

`break` exits a loop, `continue` skips to the next round.

## Functions

```palmy
def greet(name, punct="!"):
    return f"Hello, {name}{punct}"

print(greet("Ji"))              # Hello, Ji!
print(greet("Ji", punct="?"))   # Hello, Ji?

double = lambda x: x * 2
print(double(21))               # 42
```

Functions can call themselves (recursion) and remember variables from
where they were defined (closures).

## Errors

```palmy
try:
    x = 1 / 0
except error:
    print("Caught: " + error)
finally:
    print("Done")
```

## Imports

Builtin modules: `math`, `json`, `time`, `random`, `os`, `sys`.

```palmy
import math
print(math.sqrt(144))       # 12

from json import dumps, loads
print(dumps({"a": 1}))      # {"a":1}
```

Your own modules: put `helpers.palmy` next to your file, then:

```palmy
import helpers
from helpers import greet
```

Read secrets from the environment only — never hard-code keys:

```palmy
import os
api_key = os.getenv("GEMINI_API_KEY")
```

## HTTP server (built in)

```palmy
@get("/")
def home(req):
    return json({"message": "Hello from PalmyLang"})

@get("/api/trucks/:name")
def one_truck(req):
    return json({"name": req["params"]["name"]})

@post("/api/trucks")
def add_truck(req):
    return json({"added": req["json"]}, 201)

serve(8787)
```

- Route helpers: `get`, `post`, `put`, `delete` — use as decorators
  (`@get("/")`) or plain calls (`get("/", home)`).
- `route("GET", "/health", handler)` works too.
- Path params: `:name` or `{name}` → `req["params"]["name"]`.
- `req` has `method`, `path`, `query`, `headers`, `body` (raw text),
  `json` (parsed JSON or `None`), and `params`.
- Return `json(body)` or `json(body, 201)` for JSON, a string for HTML,
  a dict/list for automatic JSON, or `[status, body]`.
- `serve(port)` defaults to `127.0.0.1`; `serve(8787, "0.0.0.0")` listens
  on all interfaces. Unknown paths answer `404` JSON automatically.

## Builtins

`print`, `len`, `str`, `int`, `float`, `bool`, `type`, `range`, `list`,
`dict`, `sum`, `min`, `max`, `abs`, `round`, `sorted`, `reversed`,
`enumerate`, `zip`, `chr`, `ord` — plus HTTP: `get`, `post`, `put`,
`delete`, `route`, `json`, `serve`.

## Not in 1.0.0 yet

Classes, async/await, list comprehensions, and a package manager are
planned next. PalmyLang 1.0.0 covers variables, functions, control flow,
lists/dicts, imports, and a full HTTP backend server.

// Bridge to the Rust side. In a plain browser (npm run dev) a small mock is used,
// so the interface can be designed without building the native app.

const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function call(cmd, args) {
  if (inTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke(cmd, args);
  }
  return mock(cmd, args);
}

const demo = {
  connected: false,
  running: true,
  subscription: "https://example.com/sub",
  node: "Frankfurt 01",
  mobile: false,
  nodes: [
    { name: "Frankfurt 01", kind: "VLESS", delay: 42 },
    { name: "Amsterdam 02", kind: "Hysteria2", delay: 51 },
    { name: "Warsaw 03", kind: "VLESS", delay: 58 },
    { name: "Helsinki 01", kind: "WireGuard", delay: 63 },
  ],
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function mock(cmd, args) {
  await wait(250);
  switch (cmd) {
    case "get_state": return structuredClone(demo);
    case "connect": demo.connected = true; return null;
    case "disconnect": demo.connected = false; return null;
    case "select_node": demo.node = args.name; return null;
    case "save_settings": demo.subscription = args.subscription; return null;
    case "test_delays":
      demo.nodes.forEach((n) => (n.delay = 30 + Math.round(Math.random() * 120)));
      return structuredClone(demo.nodes);
    default: throw new Error("unknown command " + cmd);
  }
}

export const api = {
  state: () => call("get_state"),
  saveSettings: (subscription) => call("save_settings", { subscription }),
  connect: () => call("connect"),
  disconnect: () => call("disconnect"),
  selectNode: (name) => call("select_node", { name }),
  testDelays: () => call("test_delays"),
};

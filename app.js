const get = (id) => document.getElementById(id);
const examples = [
	[
		"Welcome {name}! You have {if:{premium}|premium|basic} access.",
		{ name: "Mira", premium: "true" },
	],
	["Team • {each:{players}|{upper:{it}}| / }", { players: "Kai,Mira,Noor" }],
	[
		"{mention:{id}} Game night starts {timestamp:{time}|R}",
		{ id: "123456789012345678", time: "1800000000" },
	],
];
let worker;
let timer;
function render() {
	worker?.terminate();
	clearTimeout(timer);
	const result = get("result");
	worker = new Worker("./render.js", { type: "module" });
	const finish = (message) => {
		clearTimeout(timer);
		worker.terminate();
		result.textContent = message;
	};
	worker.onmessage = (e) => finish(e.data);
	worker.onerror = () =>
		finish("Unable to load tagparse. Reload to try again.");
	timer = setTimeout(
		() => finish("Rendering timed out. Try a shorter example."),
		3000,
	);
	worker.postMessage([get("source").value, get("data").value]);
}
function load() {
	const [template, variables] = examples[get("preset").selectedIndex];
	get("source").value = template;
	get("data").value = JSON.stringify(variables, null, 2);
	render();
}
get("source").oninput = get("data").oninput = render;
get("preset").onchange = load;
get("search").oninput = (e) => {
	let matches = 0;
	for (const section of document.querySelectorAll("article")) {
		section.hidden = !section.textContent
			.toLowerCase()
			.includes(e.target.value.trim().toLowerCase());
		if (!section.hidden) matches++;
	}
	get("empty").hidden = matches > 0;
};
get("copy").onclick = async () => {
	try {
		await navigator.clipboard.writeText("npm install tagparse");
		get("copy").textContent = "Copied!";
	} catch {
		get("copy").textContent = "Select npm install tagparse";
	}
	setTimeout(() => {
		get("copy").textContent = "npm install tagparse ⧉";
	}, 1800);
};
load();

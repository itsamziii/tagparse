<script setup>
import { onMounted, onUnmounted, ref, watch } from "vue";

const examples = [
    [
        "Welcome",
        "Welcome {name}! {if:{pro}|⭐ Pro member|New member}",
        { name: "Mira", pro: "true" },
    ],
    [
        "Roster",
        "Team • {each:{players}|{upper:{it}}| / }",
        { players: "Kai,Mira,Noor" },
    ],
    [
        "Reminder",
        "{mention:{id}} Game night starts {timestamp:{time}|R}",
        { id: "123456789012345678", time: "1800000000" },
    ],
];
const active = ref(0),
    source = ref(""),
    json = ref(""),
    result = ref("Welcome Mira! ⭐ Pro member");
function load(i) {
    active.value = i;
    source.value = examples[i][1];
    json.value = JSON.stringify(examples[i][2], null, 2);
}
load(0);
let worker, timer;
function stop() {
    worker?.terminate();
    clearTimeout(timer);
}
function run() {
    stop();
    const current = new Worker(new URL("./render.js", import.meta.url), {
        type: "module",
    });
    worker = current;
    function finish(text) {
        if (current === worker) {
            result.value = text;
            stop();
        }
    }
    current.onmessage = (e) => finish(e.data);
    current.onerror = () =>
        finish("Could not load the renderer. Refresh to retry.");
    timer = setTimeout(
        () => finish("Rendering timed out. Try a smaller template."),
        3000,
    );
    current.postMessage([source.value, json.value]);
}
onMounted(run);
watch([source, json], run);
onUnmounted(stop);
</script>
<template>
<div class="studio">
<div class="modes">
<button v-for="([name],i) in examples" :key="name" :aria-pressed="active===i" @click="load(i)">{{name}}</button>
<button class="reset" @click="load(active)" title="Reset example">↺ Reset</button>
</div>
<label>Template<textarea spellcheck="false" v-model="source" rows="2" maxlength="2000"/></label>
<label>Variables · JSON<textarea spellcheck="false" v-model="json" rows="4" maxlength="4000"/></label>
<div class="preview">Output <output aria-live="polite">{{result}}</output></div>
</div>
</template>

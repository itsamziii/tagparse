import DefaultTheme from "vitepress/theme";
import Playground from "./TemplatePlayground.vue";
import "./style.css";
export default {
    extends: DefaultTheme,
    enhanceApp({ app }) {
        app.component("Playground", Playground);
    },
};

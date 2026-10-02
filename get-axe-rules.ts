import axe from "axe-core";

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
const rules = axe.getRules(tags);

console.log(JSON.stringify(rules.map(r => ({ id: r.ruleId, desc: r.description })), null, 2));
console.log(`Total rules: ${rules.length}`);

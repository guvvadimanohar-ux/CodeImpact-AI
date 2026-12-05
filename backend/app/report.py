import re


def inline(value):
    value = str(value).replace("\r", " ").replace("\n", " ")
    escaped = re.sub(r"([\\`*_\[\]<>|&#~!])", r"\\\1", value)
    return escaped


def fenced_diff(value):
    longest = max((len(run) for run in re.findall(r"`+", value)), default=0)
    fence = "`" * max(3, longest + 1)
    return [fence + "diff", value, fence]


def markdown(repo, result):
    change = result["change"]
    tests = result["tests"]
    lines = [
        "# CodeImpact AI — Change Report", "",
        "## Change", "",
        f"- Repository: {inline(repo.name)}",
        f"- Function: {inline(result['changed_function'])}",
        f"- Category: {inline(change['type'].replace('_', ' '))}",
        f"- Potentially affected callers: {result['metrics']['affected_nodes']}",
        f"- Highest caller risk: {result['metrics']['highest_risk']}/100", "",
    ]
    if change["diff"]:
        lines.extend([*fenced_diff(change["diff"]), ""])
    for key, title in [("added_calls", "Added call sites"), ("removed_calls", "Removed call sites")]:
        if change[key]:
            lines.append(f"- {title}: " + ", ".join(map(inline, change[key])))
    if "added_function" in result:
        lines.extend(["", "## Dependencies of the proposed function", ""])
        lines.extend(f"- {inline(item['id'])}" for item in result["dependencies"])
        if not result["dependencies"]:
            lines.append("No existing repository functions were resolved as dependencies.")
    lines.extend(["", "## Affected modules", ""])
    lines.extend(f"- {inline(file)} ({count})" for file, count in result["affected_modules"].items())
    if not result["affected_modules"]:
        lines.append("No structural impact detected.")
    lines.extend(["", "## Ranked impacts and caller paths", ""])
    for item in result["impacted_nodes"]:
        chain = " → ".join(map(inline, item["call_chain"]))
        lines.append(f"- {item['risk_score']}/100 ({item['impact_type']}) · {chain}")
    lines.extend(["", f"## Potentially affected tests ({tests['affected_test_count']} of {tests['total_tests']})", ""])
    lines.extend(f"- {inline(test)}" for test in tests["affected_tests"])
    if not tests["affected_tests"]:
        lines.append("No potentially affected tests detected.")
    if result["ai_status"] == "complete":
        lines.extend(["", "## AI predictions", "", inline(result.get("summary", ""))])
        for item in result["explanations"]:
            lines.append(f"- **{inline(item['node_id'])}** · {inline(item['explanation'])}")
            lines.append(f"  - Possible failure: {inline(item['possible_failure'])}")
            lines.append(f"  - Suggested validation: {inline(item['suggested_validation'])}")
    if result["checklist"]:
        lines.extend(["", "## Suggested checklist", ""])
        lines.extend(f"- [ ] {inline(item['title'])} ({item['priority']}) · {inline(item['reason'])}" for item in result["checklist"])
    lines.extend(["", "## Analysis limitations", ""])
    lines.extend(f"- {inline(warning)}" for warning in [*result["warnings"], *repo.warnings])
    return "\n".join(lines) + "\n"

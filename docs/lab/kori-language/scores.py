"""Expose the scores inside micro-langid's maximum operation."""
import ast
import re


def patterns(source):
    constants = [n.value for n in ast.walk(ast.parse(source))
                 if isinstance(n, ast.Constant) and isinstance(n.value, str) and len(n.value) >= 40]
    labels, expression = constants
    return list(zip(re.findall("..", labels), expression.split("/"), strict=True))


def scores(prefix, rules):
    text = f" {prefix.lower()} "
    ranked = []
    for code, expression in rules:
        regex = "(?s)(?=" + expression + ")"
        hits = len(re.findall(regex, text))
        ranked.append((code, hits))
    return ranked

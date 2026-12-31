"""Inspect an exact two-statement wrapper. Never run the wrapper or its payload."""
import ast
import zlib


def unpack(packed, size):
    # Remove only the compressed string constant, then compare the whole syntax
    # tree, including the codec, zlib window, argument count and all statements.
    expected = ast.parse("import zlib\nexec(zlib.decompress(''.encode('latin1'), -15))")
    actual = ast.parse(packed)
    literal = actual.body[-1].value.args[0].args[0].func.value
    if not isinstance(literal, ast.Constant) or not isinstance(literal.value, str):
        raise ValueError('Expected one literal string')
    data = literal.value.encode('latin1')
    literal.value = ''
    if ast.dump(actual) != ast.dump(expected):
        raise ValueError('Unexpected wrapper operations')
    inflater = zlib.decompressobj(-15)
    text = inflater.decompress(data, size + 1)
    if not inflater.eof or inflater.unused_data or len(text) != size:
        raise ValueError('Invalid DEFLATE stream')
    return text

"""Synthetic grayscale edge chart for four-sample coverage on 0.8 gray."""
import mujoco as mj
import numpy as np


def chart(base=204):
    xml = f"""<mujoco>
    <visual><headlight ambient="1 1 1" diffuse="0 0 0" specular="0 0 0"/></visual>
    <worldbody>
    <camera name="overview" pos="0 0 1" projection="orthographic" fovy=".48"/>
    <geom type="box" pos="0 0 -.025" size=".78 .45 .025" rgba="{base/255} {base/255} {base/255} 1"/>
    """
    for i in range(256):
        u, v = i % 16 * 24 + 8, i // 16 * 14 + 6
        x,y = .002*(u+8.25-200),.002*(120-v-4.5)
        xml += f'<geom type="box" pos="{x} {y} .005" size=".016 .008 .005" rgba="{i/255} {i/255} {i/255} 1"/>\n'
    m = mj.MjModel.from_xml_string(xml+'</worldbody></mujoco>')
    d = mj.MjData(m)
    mj.mj_forward(m,d)
    with mj.Renderer(m,height=240,width=400) as render:
        render.update_scene(d,camera='overview')
        rgb = render.render()
    out=[]
    for i in range(256):
        u, v = i % 16 * 24 + 8, i // 16 * 14 + 6
        def f(x,y):
            return int(rgb[v+y,u+x,0])
        assert f(6,3)==i
        out.append([f(16,3),f(8,0),f(0,3),f(8,8)])
    return np.array(out)


def test():
    # Right, top, left, bottom edge. Positions are in sixteenths of a
    # GL pixel, bottom up. No task images or trial outcomes enter this test.
    bits = np.array([4, 3, 11, 12])[None,:,None]
    seen = mismatch = integer_diff = 0
    for base in (0,14,19,39,51,55,77,102,128,153,178,179,204,242,245,255):
        observed = chart(base)
        samples = np.where(bits & (1 << np.arange(4)), np.arange(256)[:,None,None], base)
        a,b,c,d = (samples/255).astype(np.float32).transpose(2,0,1)
        expected = np.rint((a+b+c+d).astype(np.float64) * 63.75)
        seen += observed.size
        mismatch += np.count_nonzero(expected != observed)
        integer_diff += np.count_nonzero(np.rint(samples.mean(axis=2)) != observed)
    print(f'{seen} synthetic edge samples')
    print(f'UNORM float32 differences {mismatch}, integer resolve differences {integer_diff}')
    return mismatch


if __name__ == '__main__':
    test()

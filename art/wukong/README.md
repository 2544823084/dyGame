# 孙悟空 · 持棒公仔

这个独立场景用于确认选角姿势。用 Blender 4.3.2 的 Python API 建模，Cycles 渲染。无需外部图片、字体或材质库。运行脚本会新建空场景，建议从命令行启动独立的 Blender 进程。

在本目录执行以下命令，生成可编辑的模型、三张棚拍图和一张透明底选角图。换用新的输出目录可保留旧版本。

```sh
blender -b --factory-startup -t 4 --python-exit-code 1 -P build.py -- \
  --out ./preview --save --views front turn back selection
```

只检查轮廓和比例时可以关闭绒毛，降低分辨率和采样数。

```sh
blender -b --factory-startup -t 4 --python-exit-code 1 -P build.py -- \
  --out ./draft --size 512 --samples 6 --fur 0 --views front right
```

- `--save` 在输出目录写入 `Wukong.blend`。只保存模型时，将不带参数的 `--views` 放在命令末尾。
- `--views` 支持 `front`、`turn`、`left`、`right`、`side`、`back` 和 `selection`。最后一种隐藏背景纸，输出透明 PNG。
- `--fur` 是毛发密度系数，默认 0.82。毛发使用固定随机种子。带 Open Image Denoise 的 Blender 版本会自动启用降噪。在缺少该组件的环境中，可以提高采样数或对渲染结果单独降噪。

## 场景结构

在大纲视图中选中 `Wukong` 即可整体旋转。选中 `Head`、`Body`、`Scarf`、`Tail`、`Arm.L/R`、`Fist.L/R`、`Foot.L/R` 可分别调整各部位。左右按正面画面区分。拳头跟随手臂，绒毛跟随对应网格。

`staff.py` 生成如意金箍棒与握棒手。画面左侧的 `Fist.L` 带动金箍棒，单独转动其子对象 `Ruyi Jingu Bang` 可以绕手心调整棒身角度。编辑网格顶点后需重新生成毛发。按 F12 查看相机渲染。

`monkey.py` 定义头脸、紧箍、手臂、拳头和卷尾。紧箍上方的两束金毛遮住橙红主发束的根部，毛流和发梢颜色单独控制。`costume.py` 定义躯干、围巾、虎皮裙及靴子。`base.py` 提供曲面、材质和毛发生成函数。`build.py` 设置灯光、相机与输出。

## 选角图

`selection.png` 保留 Cycles 输出的透明度。缩放到选角位置时保留半透明毛发，直接使用 RGBA 贴图，跳过旧图集的轮廓膨胀与深色底层。以两只靴子为中心对齐站台，避免金箍棒和卷尾把角色挤向一侧。

游戏使用预渲染精灵图。这个场景保留高密度毛发供离线渲染，只制作了持棒选角姿势。脚本不会改写正式图集、战斗动作或其他角色。

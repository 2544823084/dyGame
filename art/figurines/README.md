# 一掷封神 · 七位持械公仔

在 Blender 4.3.2 中用 Python 建模和 Cycles 渲染。七个角色各有一个独立场景。角色、服装、五官、毛发和兵器都由脚本生成，场景不依赖外部图片、材质或插件。保留同级的 `wukong` 目录，脚本会复用其中的建模工具和棚拍灯光。

| 编号 | 场景 | 角色 | 武器 | 握持节点 |
| --- | --- | --- | --- | --- |
| 1 | Nezha | 哪吒 | 乾坤圈 | Fist.L |
| 2 | YangJian | 杨戬 | 三尖两刃刀 | Fist.L |
| 3 | Leizhenzi | 雷震子 | 黄金棍 | Fist.L |
| 4 | JiangZiya | 姜子牙 | 打神鞭 | Fist.L |
| 5 | Daji | 苏妲己 | 灵狐扇 | Fist.R |
| 6 | AoBing | 敖丙 | 龙牙戟 | Fist.L |
| 7 | TuXingsun | 土行孙 | 镔铁棍 | Fist.L |

## 预览

完整包中的 `预览.html` 可以离线打开，内含孙悟空参照图、七位角色的设计稿和实际渲染。点击角色后可以切换正面、侧转和背面，也可以用键盘左右键换角色、上下键换视角。打开“对照设计稿”后，在参照图下面可以切换“设计稿”“上一版”和“悟空参照”。后两项会同步切换视角，切换角色时保留参照选项。选将大厅两张图是把透明底选将图放进大厅后的试排截图。

## 看模型和调整姿势

打开对应文件夹中的 `.blend`，默认进入正交相机的实体预览。按 F12 可看完整材质、光照和绒毛。按小键盘 0 退出相机视角，按住鼠标中键环绕查看。需要查看控制点时可用 Shift + Alt + Z 开关叠加层。

在大纲视图选择与文件同名的根节点可整体移动模型。左右按正面画面的方向区分。转动 `Head` 调整头部，转动 `Arm.L` 或 `Arm.R` 会带动对应手掌。武器挂在相应的 `Fist` 下，可以单独旋转 `Weapon` 调整握持角度。毛发使用 Blender 原生曲线，跟随对应网格。修改底层曲面的形状后，建议通过脚本重新生成毛发。

模型按部件设置了旋转轴。选将立绘与战斗部件均从这些场景渲染，战斗动作由游戏中的 TypeScript 骨架驱动。生成贴图请参考[项目说明](../../README.md#重建三维美术)中的 `sprites.py`、`atlas.mjs` 与 `weapon_atlas.py`。

## 从源码重新生成

在包含 `make.py` 的目录下执行。命令行启动独立的 Blender 进程，脚本会清空该进程的初始场景。请使用新的输出目录以保留以往版本。

```sh
blender -b -t 4 --factory-startup --python-exit-code 1 -P make.py -- 2 \
  --out ./preview --save --fur 1.02 --views front turn back selection
```

把编号 2 换成表中对应的数字即可生成其他角色。输出到 `preview/YangJian/` 等目录。去掉 `--save` 只渲染图片。若只需保存模型，可将空的 `--views` 放在命令末尾。

在 Bash 中生成整组并校验模型可使用以下命令。

```sh
set -e
for id in 1 2 3 4 5 6 7; do
  front=1088/12
  if [ "$id" = 2 ]; then front=1216/17; fi
  blender -b -t 4 --factory-startup --python-exit-code 1 -P make.py -- "$id" \
    --out ./preview --save --fur 1.02 \
    --views front/"$front" turn/650/8 back/512/6 selection/580/7
done
blender -b -t 4 --factory-startup --python-exit-code 1 -P verify.py -- ./preview
```

- 视角可选 `front`、`turn`、`left`、`right`、`side`、`back` 和 `selection`。最后一种关闭背景，输出带半透明毛发边缘的 RGBA PNG。使用时直接按透明度混合，无需加描边或扩边。
- 单个视角可写为 `名称/边长/采样数`。普通名称使用 `--size` 和 `--samples` 的值，默认 1024 像素和 32 次采样。交付预览采用低采样搭配 Open Image Denoise 降噪，参数见批量命令。使用没有内置降噪的 Blender 版本时，可增加采样数。
- 毛发密度系数 `--fur` 默认为 1.02。调整造型时可先使用 `--fur 0 --size 384 --samples 3` 加快试渲染。正式检查要求场景含毛发。
- `verify.py` 重新打开场景，检查网格、毛发、相机范围和武器挂点，转动手腕测试兵器是否随动。只校验部分角色时可在目录后追加英文场景名，例如 `./preview Nezha YangJian`。检查不会保存改动。

## 文件分工

`make.py` 管理尺寸、材质、握点、层级和导出。`faces.py` 建立脸部曲面与表情。`locks.py` 和 `creatures.py` 分别处理发型冠饰及动物角色的羽翼、毛皮和龙尾。`finish.py` 沿曲面铺设发丝，控制面颊色调、狐狸尾尖和棚拍反光。`wardrobe.py` 和 `arms.py` 生成衣甲、四肢和手势。`weapons.py` 构建独立武器及浮雕。

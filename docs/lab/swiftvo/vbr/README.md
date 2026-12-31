# VBR · Campus train 1

© 2024 RVP Group, Sapienza University of Rome. The original recordings, calibration and ground truth and this derived subset are licensed under [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/). The license also covers the derived reference coordinates in frames.json. See the [official license](https://github.com/rvp-group/vbr-devkit/blob/658cadef984f3bb6807ab4803fdacedd501284d9/LICENSE-DATA.md) and the [VBR dataset page](https://rvp-group.net/slam-dataset.html).

Leonardo Brizi, Emanuele Giacomini, Luca Di Giammarino, Simone Ferrari, Omar Salem, Lorenzo De Rebotti and Giorgio Grisetti, [VBR: A Vision Benchmark in Rome](https://arxiv.org/abs/2404.11322), ICRA 2024, pp. 15868–15874.

The subset uses 25 consecutive left-camera images at zero-based indices 430–454 of [campus_train1_00.bag](https://www.diag.uniroma1.it/campus_train1/campus_train1_00.bag). The preparation script decodes the 1388 × 700 RGGB8 planes by bilinear interpolation and resizes the full image to 512 × 288 with Lanczos. Each PNG preserves all RGB bytes of that resized input. Time and reference data come from the bag, [ground truth](https://www.diag.uniroma1.it/campus_train1/campus_train1_gt.txt) and [calibration](https://www.diag.uniroma1.it/campus_train1/vbr_calib.yaml). Camera poses are expressed relative to the first selected camera pose. This conversion is specific to this example.

本目录的 VBR 连续图像、标定和参考位姿采用 CC BY-SA 4.0 许可。来源为罗马第一大学 RVP Group 的 Campus train 1 左相机第 430 至 454 帧。以双线性插值解码 RGGB8，保留完整视野，使用 Lanczos 缩放至 512 × 288 并以无损 PNG 保存。同步相机参考位姿以首帧为原点。

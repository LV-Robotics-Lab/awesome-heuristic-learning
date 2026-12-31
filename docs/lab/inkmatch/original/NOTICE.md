# Credits and terms

The [MIT License](LICENSE), copyright 2026 ArtificialZeng, applies to this project's original code and its accompanying documentation. It does not relicense any third-party code, datasets, model weights, images, benchmark material or comparator outputs. Original code and reproduction work were developed with AI assistance. No affiliation with or endorsement by the comparator authors is implied.

* [Brenden Lake, Ruslan Salakhutdinov and Joshua Tenenbaum, Omniglot](https://github.com/brendenlake/omniglot) supply the original one-shot tasks and character data. The project links to their archives. Running board.py locally embeds their task PNGs in an offline page.
* [Han Xiao, Kashif Rasul and Roland Vollgraf, Fashion-MNIST](https://github.com/zalandoresearch/fashion-mnist) supply the clothing data. Source archives remain with the authors.
* [Jiayi Weng, Beating Neural Nets with Code](https://trinkle23897.github.io/beating-neural-nets/) supplies the motivating measurements and archived predictions. We report comparative decision indices and counts derived from [this revision](https://github.com/Trinkle23897/beating-neural-nets/tree/bbf62bc062c414a93d293769867ca0a9adfae2ae/four-cv-tasks). Comparator models and raw prediction archives are not included.
* NumPy, SciPy, OpenCV and scikit-image are separate dependencies with their own terms. The backend uses a C++17 standard library. The clothing experiment can call Apple Accelerate on macOS.

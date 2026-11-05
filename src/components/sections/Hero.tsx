import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CloudUpload,
  ArrowRight,
  Play,
  ShieldCheck,
  Monitor,
  Smartphone,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

// Exact sub-pixel contour paths of the 3D Cloud Upload Icon white border in 1433x1098 native image space
const SLIDE1_CLOUD_BORDER_PATH =
  "M 426.0 846.4 L 430.0 846.0 L 434.0 846.0 L 438.0 846.0 L 442.0 846.1 L 446.0 846.6 L 450.0 847.0 L 454.0 847.4 L 458.0 848.2 L 462.0 849.3 L 466.0 850.7 L 470.0 852.0 L 474.0 853.8 L 478.0 855.8 L 482.0 858.0 L 486.0 860.7 L 490.0 863.6 L 494.0 866.9 L 498.0 870.2 L 501.9 874.0 L 505.2 878.0 L 508.3 882.0 L 511.0 886.0 L 513.6 890.0 L 515.7 894.0 L 517.6 898.0 L 519.2 902.0 L 520.6 906.0 L 521.7 910.0 L 522.8 914.0 L 523.6 918.0 L 524.8 921.5 L 528.0 922.9 L 532.0 923.2 L 536.0 923.9 L 540.0 924.7 L 544.0 926.0 L 548.0 927.3 L 552.0 928.9 L 556.0 931.2 L 560.0 933.9 L 564.0 937.1 L 568.0 941.0 L 572.0 945.0 L 575.5 949.0 L 578.3 953.0 L 580.7 957.0 L 582.7 961.0 L 584.3 965.0 L 585.7 969.0 L 586.8 973.0 L 587.6 977.0 L 588.0 981.0 L 588.0 985.0 L 588.0 989.0 L 587.9 993.0 L 587.2 997.0 L 586.4 1001.0 L 585.3 1005.0 L 583.8 1009.0 L 581.9 1013.0 L 579.6 1017.0 L 576.9 1021.0 L 573.7 1025.0 L 570.0 1029.0 L 566.0 1032.7 L 562.0 1035.7 L 558.0 1038.2 L 554.0 1040.2 L 550.0 1041.8 L 546.0 1043.1 L 542.0 1044.0 L 538.0 1044.8 L 534.0 1045.0 L 530.0 1045.0 L 526.0 1045.0 L 522.0 1044.8 L 518.0 1044.1 L 514.0 1044.0 L 510.0 1044.0 L 506.0 1044.0 L 502.0 1044.0 L 498.0 1043.6 L 494.0 1043.1 L 490.0 1043.0 L 486.0 1043.0 L 482.0 1043.0 L 478.0 1042.9 L 474.0 1042.2 L 470.0 1042.0 L 466.0 1042.0 L 462.0 1042.0 L 458.0 1042.0 L 454.0 1042.0 L 450.0 1042.0 L 446.0 1041.8 L 442.0 1041.1 L 438.0 1041.0 L 434.0 1041.0 L 430.0 1041.0 L 426.0 1041.0 L 422.0 1040.9 L 418.0 1040.4 L 414.0 1040.0 L 410.0 1040.0 L 406.0 1040.0 L 402.0 1040.0 L 398.0 1040.0 L 394.0 1039.9 L 390.0 1039.4 L 386.0 1039.0 L 382.0 1039.0 L 378.0 1039.0 L 374.0 1039.0 L 370.0 1039.0 L 366.0 1038.9 L 362.0 1038.4 L 358.0 1038.0 L 354.0 1038.0 L 350.0 1038.0 L 346.0 1038.0 L 342.0 1038.0 L 338.0 1037.9 L 334.0 1037.4 L 330.0 1037.0 L 326.0 1037.0 L 322.0 1037.0 L 318.0 1036.9 L 314.0 1036.4 L 310.0 1035.6 L 306.0 1034.6 L 302.0 1033.2 L 298.0 1031.2 L 294.0 1028.8 L 290.0 1025.7 L 286.0 1022.0 L 282.4 1018.0 L 279.4 1014.0 L 276.9 1010.0 L 275.2 1006.0 L 273.7 1002.0 L 272.4 998.0 L 271.6 994.0 L 271.1 990.0 L 271.0 986.0 L 271.0 982.0 L 271.1 978.0 L 271.6 974.0 L 272.4 970.0 L 273.4 966.0 L 274.7 962.0 L 276.3 958.0 L 278.3 954.0 L 280.7 950.0 L 283.6 946.0 L 286.6 942.0 L 290.1 938.2 L 294.0 934.9 L 298.0 931.3 L 302.0 928.3 L 306.0 925.8 L 310.0 923.8 L 314.0 922.0 L 318.0 920.7 L 322.0 919.4 L 326.0 918.6 L 330.0 918.0 L 334.0 917.8 L 338.0 917.2 L 342.0 917.5 L 345.3 915.8 L 347.0 912.0 L 348.6 908.0 L 350.3 904.0 L 352.3 900.0 L 354.3 896.0 L 356.4 892.0 L 358.8 888.0 L 361.6 884.0 L 364.8 880.0 L 368.1 876.0 L 372.0 872.0 L 376.0 868.2 L 380.0 865.0 L 384.0 862.0 L 388.0 859.4 L 392.0 857.0 L 396.0 854.9 L 400.0 853.2 L 404.0 851.4 L 408.0 850.1 L 412.0 849.1 L 416.0 848.1 L 420.0 847.2 L 424.0 846.8 Z";

const SLIDE2_CLOUD_BORDER_PATH =
  "M 356.0 856.4 L 360.0 856.0 L 364.0 856.0 L 368.0 856.2 L 372.0 856.9 L 376.0 857.2 L 380.0 858.0 L 384.0 858.9 L 388.0 859.9 L 392.0 861.0 L 396.0 862.4 L 400.0 864.2 L 404.0 865.8 L 408.0 867.8 L 412.0 870.2 L 416.0 872.9 L 420.0 876.0 L 424.0 879.2 L 427.9 883.0 L 431.2 887.0 L 434.5 891.0 L 437.2 895.0 L 439.6 899.0 L 441.7 903.0 L 443.6 907.0 L 445.2 911.0 L 446.7 915.0 L 447.9 919.0 L 448.9 923.0 L 449.8 927.0 L 451.4 930.1 L 455.0 931.0 L 459.0 931.4 L 463.0 932.0 L 467.0 932.7 L 471.0 934.0 L 475.0 935.4 L 479.0 937.3 L 483.0 939.4 L 487.0 942.1 L 491.0 945.3 L 495.0 949.0 L 498.5 953.0 L 501.3 957.0 L 503.8 961.0 L 505.9 965.0 L 507.6 969.0 L 509.0 973.0 L 510.1 977.0 L 511.0 981.0 L 511.8 985.0 L 512.0 989.0 L 512.0 993.0 L 511.9 997.0 L 511.4 1001.0 L 510.6 1005.0 L 509.6 1009.0 L 508.2 1013.0 L 506.6 1017.0 L 504.7 1021.0 L 502.3 1025.0 L 499.4 1029.0 L 495.9 1033.0 L 492.0 1036.6 L 488.0 1039.5 L 484.0 1041.7 L 480.0 1043.7 L 476.0 1045.3 L 472.0 1046.7 L 468.0 1047.8 L 464.0 1048.6 L 460.0 1049.0 L 456.0 1049.0 L 452.0 1049.0 L 448.0 1049.0 L 444.0 1049.0 L 440.0 1049.0 L 436.0 1048.6 L 432.0 1048.1 L 428.0 1048.0 L 424.0 1048.0 L 420.0 1048.0 L 416.0 1048.0 L 412.0 1048.0 L 408.0 1048.0 L 404.0 1048.0 L 400.0 1048.0 L 396.0 1048.0 L 392.0 1048.0 L 388.0 1048.0 L 384.0 1047.9 L 380.0 1047.4 L 376.0 1047.0 L 372.0 1047.0 L 368.0 1047.0 L 364.0 1047.0 L 360.0 1047.0 L 356.0 1047.0 L 352.0 1047.0 L 348.0 1047.0 L 344.0 1047.0 L 340.0 1047.0 L 336.0 1047.0 L 332.0 1047.0 L 328.0 1047.0 L 324.0 1047.0 L 320.0 1047.0 L 316.0 1047.0 L 312.0 1047.0 L 308.0 1047.0 L 304.0 1046.6 L 300.0 1046.1 L 296.0 1046.0 L 292.0 1046.0 L 288.0 1046.0 L 284.0 1046.0 L 280.0 1046.0 L 276.0 1046.0 L 272.0 1046.0 L 268.0 1046.0 L 264.0 1046.0 L 260.0 1046.0 L 256.0 1046.0 L 252.0 1046.0 L 248.0 1045.9 L 244.0 1045.2 L 240.0 1044.3 L 236.0 1043.0 L 232.0 1041.6 L 228.0 1039.7 L 224.0 1037.3 L 220.0 1034.4 L 216.1 1030.9 L 212.7 1027.0 L 209.8 1023.0 L 207.5 1019.0 L 205.6 1015.0 L 204.0 1011.0 L 202.7 1007.0 L 201.6 1003.0 L 201.0 999.0 L 200.6 995.0 L 200.2 991.0 L 200.8 987.0 L 201.1 983.0 L 201.9 979.0 L 202.9 975.0 L 204.0 971.0 L 205.6 967.0 L 207.3 963.0 L 209.4 959.0 L 211.9 955.0 L 215.1 951.0 L 219.0 947.0 L 223.0 943.1 L 227.0 939.9 L 231.0 937.3 L 235.0 935.1 L 239.0 933.2 L 243.0 931.7 L 247.0 930.4 L 251.0 929.4 L 255.0 928.6 L 259.0 928.1 L 263.0 928.0 L 267.0 928.0 L 270.9 927.8 L 273.7 925.8 L 275.0 922.0 L 276.3 918.0 L 277.8 914.0 L 279.4 910.0 L 281.3 906.0 L 283.4 902.0 L 285.8 898.0 L 288.3 894.0 L 291.3 890.0 L 295.0 886.0 L 299.0 882.0 L 303.0 878.0 L 307.0 874.5 L 311.0 871.7 L 315.0 869.3 L 319.0 867.0 L 323.0 865.0 L 327.0 863.4 L 331.0 861.8 L 335.0 860.3 L 339.0 859.1 L 343.0 858.2 L 347.0 857.6 L 351.0 857.0 L 355.0 856.6 Z";

// Exact sub-pixel contour path of the 3D Cloud Upload Icon white border in 1536x1024 native image space for Slide 4
const SLIDE4_CLOUD_BORDER_PATH =
  "M 831.0 639.4 L 827.0 640.2 L 823.0 641.0 L 819.0 641.9 L 815.0 643.0 L 811.0 644.3 L 807.0 645.8 L 803.0 647.4 L 799.0 649.4 L 795.0 651.7 L 791.0 653.8 L 787.0 656.4 L 783.0 659.4 L 779.0 662.6 L 775.0 666.0 L 771.2 670.0 L 767.9 674.0 L 764.4 678.0 L 761.7 682.0 L 759.0 686.0 L 756.4 690.0 L 754.3 694.0 L 752.4 698.0 L 750.7 702.0 L 749.0 706.0 L 747.7 710.0 L 746.4 714.0 L 745.4 718.0 L 743.6 721.9 L 740.0 724.0 L 736.0 724.0 L 732.0 724.0 L 728.0 724.0 L 724.0 724.4 L 720.0 725.1 L 716.0 725.9 L 712.0 727.0 L 708.0 728.3 L 704.0 729.8 L 700.0 731.7 L 696.0 733.4 L 692.0 735.7 L 688.0 738.4 L 684.0 741.4 L 680.0 744.8 L 676.1 748.1 L 672.8 752.0 L 669.4 756.0 L 666.7 760.0 L 664.0 764.0 L 661.4 768.0 L 659.4 772.0 L 657.8 776.0 L 656.2 780.0 L 654.7 784.0 L 653.4 788.0 L 652.4 792.0 L 651.6 796.0 L 650.8 800.0 L 648.9 804.0 L 647.2 808.0 L 648.4 811.7 L 652.0 813.5 L 656.0 814.0 L 660.0 814.0 L 664.0 814.0 L 668.0 814.0 L 672.0 814.0 L 676.0 814.0 L 680.0 814.0 L 684.0 814.0 L 688.0 814.0 L 692.0 814.0 L 696.0 814.0 L 700.0 814.0 L 704.0 814.0 L 708.0 814.1 L 712.0 814.8 L 716.0 815.4 L 720.0 816.7 L 724.0 818.3 L 728.0 820.7 L 732.0 824.0 L 735.9 828.0 L 739.0 832.0 L 741.2 836.0 L 742.6 840.0 L 743.6 844.0 L 744.0 848.0 L 744.0 852.0 L 744.0 856.0 L 744.0 860.0 L 744.0 864.0 L 744.0 868.0 L 744.0 872.0 L 744.0 876.0 L 744.0 880.0 L 744.0 884.0 L 744.1 888.0 L 745.2 892.0 L 748.0 894.8 L 752.0 895.9 L 756.0 895.2 L 760.0 893.0 L 764.0 890.6 L 768.0 890.0 L 772.0 890.0 L 776.0 890.0 L 780.0 890.0 L 784.0 890.0 L 788.0 890.0 L 792.0 890.0 L 796.0 890.0 L 800.0 890.0 L 804.0 890.0 L 808.0 890.0 L 812.0 890.0 L 816.0 890.0 L 820.0 890.0 L 824.0 890.0 L 828.0 890.0 L 832.0 890.0 L 836.0 890.0 L 840.0 890.0 L 844.0 890.0 L 848.0 890.0 L 852.0 890.0 L 856.0 890.0 L 860.0 890.0 L 864.0 890.0 L 868.0 890.0 L 872.0 890.0 L 876.0 890.0 L 880.0 890.0 L 884.0 890.0 L 888.0 890.0 L 892.0 890.0 L 896.0 890.0 L 900.0 890.0 L 904.0 890.0 L 908.0 890.0 L 912.0 890.0 L 916.0 890.0 L 920.0 890.0 L 924.0 890.0 L 928.0 890.0 L 932.0 890.0 L 936.0 890.0 L 940.0 890.0 L 944.0 890.0 L 948.0 890.0 L 952.0 890.0 L 956.0 889.8 L 960.0 889.1 L 964.0 888.4 L 968.0 887.4 L 972.0 886.3 L 976.0 884.8 L 980.0 883.3 L 984.0 881.7 L 988.0 879.4 L 992.0 877.0 L 996.0 874.3 L 1000.0 871.2 L 1004.0 867.9 L 1008.0 864.0 L 1011.4 860.0 L 1014.3 856.0 L 1017.0 852.0 L 1019.2 848.0 L 1021.2 844.0 L 1023.0 840.0 L 1024.6 836.0 L 1026.0 832.0 L 1027.1 828.0 L 1028.0 824.0 L 1028.8 820.0 L 1029.4 816.0 L 1030.0 812.0 L 1030.0 808.0 L 1030.0 804.0 L 1029.8 800.0 L 1029.1 796.0 L 1028.6 792.0 L 1027.8 788.0 L 1026.9 784.0 L 1025.7 780.0 L 1024.3 776.0 L 1023.0 772.0 L 1021.2 768.0 L 1019.2 764.0 L 1017.2 760.0 L 1014.7 756.0 L 1011.9 752.0 L 1008.8 748.0 L 1005.0 744.0 L 1001.0 740.0 L 997.0 736.2 L 993.0 733.3 L 989.0 730.7 L 985.0 728.3 L 981.0 726.3 L 977.0 724.4 L 973.0 723.1 L 969.0 722.0 L 965.0 721.0 L 961.0 720.2 L 957.0 719.9 L 953.0 719.2 L 949.0 719.1 L 945.0 719.5 L 941.3 717.7 L 939.4 714.0 L 938.4 710.0 L 937.3 706.0 L 935.8 702.0 L 934.3 698.0 L 932.7 694.0 L 930.7 690.0 L 928.4 686.0 L 926.0 682.0 L 923.3 678.0 L 920.2 674.0 L 916.9 670.0 L 913.0 666.0 L 909.0 662.1 L 905.0 658.9 L 901.0 656.0 L 897.0 653.4 L 893.0 651.0 L 889.0 648.8 L 885.0 647.0 L 881.0 645.6 L 877.0 644.0 L 873.0 642.7 L 869.0 641.6 L 865.0 640.6 L 861.0 639.9 L 857.0 639.2 L 853.0 639.0 L 849.0 639.0 L 845.0 639.0 L 841.0 639.0 L 837.0 639.0 L 833.0 639.1 Z";

// Smooth directional scroll animation variants for carousel slides
const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 80 : -80,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
    transition: {
      x: { duration: 0.5, ease: [0.25, 1, 0.5, 1] },
      opacity: { duration: 0.35, ease: "easeOut" },
    },
  },
  exit: (direction: number) => ({
    x: direction > 0 ? -80 : 80,
    opacity: 0,
    transition: {
      x: { duration: 0.38, ease: [0.25, 1, 0.5, 1] },
      opacity: { duration: 0.25, ease: "easeIn" },
    },
  }),
};

export function Hero() {
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [direction, setDirection] = useState(1);
  const [touchStart, setTouchStart] = useState<number | null>(null);

  const TOTAL_SLIDES = 4;

  const nextSlide = () => {
    setDirection(1);
    setActiveSlide((prev) => (prev + 1) % TOTAL_SLIDES);
  };

  const prevSlide = () => {
    setDirection(-1);
    setActiveSlide((prev) => (prev - 1 + TOTAL_SLIDES) % TOTAL_SLIDES);
  };

  const goToSlide = (index: number) => {
    setDirection(index >= activeSlide ? 1 : -1);
    setActiveSlide(index);
  };

  useEffect(() => {
    if (videoModalOpen) return;
    const timer = window.setInterval(() => {
      setDirection(1);
      setActiveSlide((prev) => (prev + 1) % TOTAL_SLIDES);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [activeSlide, videoModalOpen]);

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStart(e.targetTouches[0].clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStart === null) return;
    const touchEnd = e.changedTouches[0].clientX;
    const diff = touchStart - touchEnd;
    if (diff > 50) {
      nextSlide();
    } else if (diff < -50) {
      prevSlide();
    }
    setTouchStart(null);
  };

  const scrollToPricing = () => {
    const el = document.getElementById("pricing");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  // ── SLIDE 1 FEATURE ITEMS (Untouched Childhood Memories) ──
  const featureItems = [
    {
      icon: (
        <div className="w-12 h-12 xl:w-14 xl:h-14 rounded-2xl bg-[#FFF0F6] border border-[#F20B78]/20 flex items-center justify-center shrink-0 text-[#F20B78] shadow-[0_4px_12px_rgba(242,11,120,0.08)]">
          <ShieldCheck className="w-6 h-6 xl:w-7 xl:h-7" strokeWidth={2.2} />
        </div>
      ),
      title: "Safe & Private",
      description: (
        <>
          Your memories,
          <br />
          always protected
        </>
      ),
    },
    {
      icon: (
        <div className="w-12 h-12 xl:w-14 xl:h-14 rounded-2xl bg-[#F0F9FF] border border-[#159DEB]/25 flex items-center justify-center shrink-0 text-[#159DEB] shadow-[0_4px_12px_rgba(21,157,235,0.08)]">
          <span className="text-[12.5px] xl:text-[14.5px] font-black tracking-tight border-[2px] border-[#159DEB] rounded-md px-1.5 py-0.5 leading-none">
            4K
          </span>
        </div>
      ),
      title: "Original Quality",
      description: (
        <>
          Keep every moment
          <br />
          as it was
        </>
      ),
    },
    {
      icon: (
        <div className="w-12 h-12 xl:w-14 xl:h-14 rounded-2xl bg-[#F5F3FF] border border-[#8B32F5]/25 flex items-center justify-center shrink-0 text-[#8B32F5] shadow-[0_4px_12px_rgba(139,50,245,0.08)]">
          <div className="flex items-center gap-0.5 text-[#8B32F5]">
            <Monitor className="w-5 h-5 xl:w-6 xl:h-6" strokeWidth={2.2} />
            <Smartphone className="w-4 h-4 xl:w-[18px] xl:h-[18px] -ml-1" strokeWidth={2.2} />
          </div>
        </div>
      ),
      title: "Access Anywhere",
      description: (
        <>
          Web, mobile &amp; desktop
        </>
      ),
    },
  ];

  const isSlide2 = activeSlide === 1;
  const isSlide3 = activeSlide === 2;
  const isSlide4 = activeSlide === 3;

  return (
    <section className="relative w-full min-h-screen lg:h-screen bg-white flex flex-col justify-between pt-20 sm:pt-22 lg:pt-[70px] xl:pt-[76px] pb-0 overflow-hidden selection:bg-[#F20B78]/20 selection:text-[#F20B78]">
      {/* ── Authoritative Hero Background Image with Smooth Crossfade ── */}
      <img
        src="/hero_background.png"
        alt=""
        aria-hidden="true"
        className={`absolute inset-0 w-full h-full object-cover object-bottom pointer-events-none select-none z-0 transition-opacity duration-700 ${
          isSlide3 ? "opacity-0" : "opacity-100"
        }`}
        loading="eager"
      />
      <img
        src="/hero_backgrounds.png"
        alt=""
        aria-hidden="true"
        className={`absolute inset-0 w-full h-full object-cover object-bottom pointer-events-none select-none z-0 transition-opacity duration-700 ${
          isSlide3 ? "opacity-100" : "opacity-0"
        }`}
        loading="eager"
      />

      {/* ── Main Full-Screen Split Container (Tight, balanced spacing with Navbar) ── */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="flex-1 flex items-center w-full max-w-[1640px] mx-auto px-6 sm:px-10 lg:px-12 xl:px-16 relative z-10 my-auto"
      >
        <AnimatePresence mode="wait" custom={direction}>
          {activeSlide === 0 ? (
            /* ════════════════════════════════════════════════════════════════════
               SLIDER 01 — EXISTING CHILDHOOD MEMORIES SLIDE (100% UNMODIFIED)
               ════════════════════════════════════════════════════════════════════ */
            <motion.div
              key="hero-slide-1"
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="w-full flex flex-col lg:flex-row items-center justify-between gap-6 lg:gap-2 xl:gap-4"
            >
              {/* ── Left Content Area (Exact Same Scale, Colors, Font Sizes & Button Style as Slide 2) ── */}
              <div className="w-full lg:w-[46%] xl:w-[46%] shrink-0 flex flex-col items-start justify-center text-left z-20">
                <div className="w-full max-w-[580px] xl:max-w-[660px] flex flex-col items-start">
                  {/* Announcement Badge */}
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4 }}
                    className="inline-flex items-center gap-2.5 px-5 xl:px-6 py-2 xl:py-2.5 rounded-full border border-[#F20B78]/20 bg-gradient-to-r from-[#FFF0F6] via-[#FFF5F9] to-[#FCE7F3] text-[#C80D62] text-[13.5px] sm:text-[15px] lg:text-[16px] xl:text-[17.5px] font-bold w-fit mb-4 xl:mb-5 shadow-[0_4px_16px_rgba(242,11,120,0.08)]"
                  >
                    {/* Star + sparkle icon matching reference */}
                    <svg
                      className="w-[18px] h-[18px] xl:w-[21px] xl:h-[21px] text-[#F20B78] shrink-0"
                      viewBox="0 0 20 20"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M9.5 2.5L11.4 7.1L16.3 7.5L12.6 10.7L13.7 15.5L9.5 12.9L5.3 15.5L6.4 10.7L2.7 7.5L7.6 7.1L9.5 2.5Z"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle cx="16.5" cy="3.5" r="1" fill="currentColor" />
                    </svg>
                    <span>Your Child’s Journey, Always Secure</span>
                  </motion.div>

                  {/* Main Heading — Unified Font Size & Line Spacing across all 4 Hero Slides */}
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.1 }}
                    className="w-full"
                  >
                    <h1 className="text-[clamp(2.25rem,3.65vw,4.3rem)] font-extrabold text-[#101B49] tracking-[-0.025em] leading-[1.11]">
                      {/* Line 1: Preserve Your + 3 Golden Spark Rays */}
                      <span className="whitespace-nowrap inline-flex items-center relative">
                        <span>Preserve Your</span>
                        <svg
                          className="w-10 h-10 sm:w-12 sm:h-12 xl:w-14 xl:h-14 text-[#FFB323] ml-3 xl:ml-4 -mt-3 xl:-mt-4 shrink-0 overflow-visible"
                          viewBox="0 0 48 44"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          {/* Top steep ray */}
                          <path
                            d="M6 22L13 4"
                            stroke="#FFB323"
                            strokeWidth="5.4"
                            strokeLinecap="round"
                          />
                          {/* Middle diagonal ray */}
                          <path
                            d="M16 28L34 16"
                            stroke="#FFB323"
                            strokeWidth="5.4"
                            strokeLinecap="round"
                          />
                          {/* Bottom horizontal ray */}
                          <path
                            d="M20 37L40 37"
                            stroke="#FFB323"
                            strokeWidth="5.4"
                            strokeLinecap="round"
                          />
                        </svg>
                      </span>

                      {/* Line 2: Child's Precious */}
                      <span className="whitespace-nowrap block mt-0.5">
                        Child’s Precious
                      </span>

                      {/* Line 3: Moments Forever + Blue Curved Underline under "Forever" */}
                      <span className="block mt-0.5 relative w-fit whitespace-nowrap">
                        <span
                          style={{
                            backgroundImage:
                              "linear-gradient(90deg, #F20B78 0%, #F20B78 28%, #FF7A18 46%, #FFB323 57%, #229ED9 74%, #0284C7 100%)",
                          }}
                          className="bg-clip-text text-transparent inline-block pb-3 -mb-2 pr-1 font-extrabold"
                        >
                          Moments Forever
                        </span>
                        {/* Sky-Blue Curved Underline Accent beneath "Forever" */}
                        <svg
                          className="absolute -bottom-1.5 xl:-bottom-2 left-[53%] w-[46%] h-3 xl:h-4 pointer-events-none overflow-visible"
                          viewBox="0 0 160 14"
                          fill="none"
                          preserveAspectRatio="none"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path
                            d="M4 10C48 3.5 112 3.5 156 10"
                            stroke="url(#foreverBlueUnderline)"
                            strokeWidth="4.8"
                            strokeLinecap="round"
                          />
                          <defs>
                            <linearGradient id="foreverBlueUnderline" x1="0%" y1="0%" x2="100%" y2="0%">
                              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
                              <stop offset="50%" stopColor="#0EA5E9" stopOpacity="1" />
                              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.45" />
                            </linearGradient>
                          </defs>
                        </svg>
                      </span>
                    </h1>
                  </motion.div>

                  {/* CTA Buttons Row — Exact Same Font Size, Padding & Height as Slide 2 */}
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.25 }}
                    className="mt-6 xl:mt-8 flex flex-wrap sm:flex-nowrap items-center justify-start gap-3 xl:gap-4 w-full"
                  >
                    {/* Primary Button */}
                    <button
                      onClick={scrollToPricing}
                      className="group relative px-5 sm:px-6 xl:px-7 py-3.5 xl:py-4 rounded-full bg-gradient-to-r from-[#F20B78] via-[#9B2DEF] to-[#0EA5E9] text-white font-bold text-[clamp(0.9rem,1.02vw,1.14rem)] whitespace-nowrap shadow-[0_10px_26px_-4px_rgba(242,11,120,0.45)] hover:shadow-[0_14px_32px_-4px_rgba(242,11,120,0.58)] hover:scale-[1.02] active:scale-[0.99] transition-all flex items-center gap-2 cursor-pointer border-0 h-[50px] lg:h-[54px] xl:h-[58px] justify-center shrink-0"
                    >
                      <CloudUpload className="w-5 h-5 xl:w-5.5 xl:h-5.5 stroke-white stroke-[2.2] shrink-0" />
                      <span>Start Saving Memories</span>
                      <ArrowRight
                        className="w-[17px] h-[17px] xl:w-[19px] xl:h-[19px] transition-transform group-hover:translate-x-1 shrink-0"
                        strokeWidth={2.4}
                      />
                    </button>
                  </motion.div>

                  {/* ── Feature Highlights (Section 6 — Larger Scale & Flush Alignment) ── */}
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.35 }}
                    id="features"
                    className="mt-7 xl:mt-9 pt-1 grid grid-cols-3 gap-3 sm:hidden w-full"
                  >
                    {featureItems.map((item, idx) => (
                      <div key={idx} className="flex flex-col items-center text-center">
                        <div className="mb-1.5">{item.icon}</div>
                        <h2 className="text-[14px] font-extrabold text-[#101B49] tracking-tight m-0 leading-snug">
                          {item.title}
                        </h2>
                        <p className="text-[12px] text-slate-500 leading-[1.35] mt-0.5 m-0">
                          {item.description}
                        </p>
                      </div>
                    ))}
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.35 }}
                    className="hidden sm:flex items-start justify-between w-full mt-7 xl:mt-9 pt-1"
                  >
                    {featureItems.map((item, idx) => (
                      <div key={idx} className="contents">
                        <div className="flex flex-col items-center text-center shrink-0">
                          <div className="mb-2 xl:mb-2.5">{item.icon}</div>
                          <h2 className="text-[14.5px] lg:text-[15.5px] xl:text-[17.5px] font-extrabold text-[#101B49] tracking-tight m-0 leading-snug whitespace-nowrap">
                            {item.title}
                          </h2>
                          <p className="text-[12px] lg:text-[13px] xl:text-[14px] text-slate-500 leading-[1.38] mt-1 m-0 font-normal">
                            {item.description}
                          </p>
                        </div>
                        {idx < featureItems.length - 1 && (
                          <div className="h-16 xl:h-[72px] w-px bg-slate-200/90 self-center shrink-0 mx-1" />
                        )}
                      </div>
                    ))}
                  </motion.div>
                </div>
              </div>

              {/* ── Right Hero Visual Column (Same alignment & sizing as Slide 2, with exact Cloud Border Lighting Animation) ── */}
              <div className="w-full lg:w-[53%] xl:w-[54%] lg:ml-auto lg:-mr-6 xl:-mr-10 flex items-center justify-center lg:justify-end relative mt-4 lg:mt-0 z-10">
                <div className="relative w-full flex items-center justify-center lg:justify-end select-none">
                  <svg
                    viewBox="0 0 1433 1098"
                    preserveAspectRatio="xMaxYMid meet"
                    role="img"
                    aria-label="WebMyDrive Childhood Memories - Child with teddy bear, laptop, and smartphone dashboard"
                    className="w-full h-auto max-h-[540px] lg:max-h-[calc(100vh-115px)] xl:max-h-[calc(100vh-108px)] select-none pointer-events-none overflow-visible"
                  >
                    <defs>
                      <linearGradient id="cloudBorderNeonSlide1" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#00E5FF" />
                        <stop offset="45%" stopColor="#159DEB" />
                        <stop offset="100%" stopColor="#F20B78" />
                      </linearGradient>
                      <linearGradient id="cloudPinkBeamSlide1" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#FF55B8" />
                        <stop offset="50%" stopColor="#F20B78" />
                        <stop offset="100%" stopColor="#D6076A" />
                      </linearGradient>
                      <linearGradient id="cloudBlueBeamSlide1" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#38BDF8" />
                        <stop offset="50%" stopColor="#00E5FF" />
                        <stop offset="100%" stopColor="#159DEB" />
                      </linearGradient>
                      <filter id="cloudBorderGlowSlide1" x="-25%" y="-25%" width="150%" height="150%">
                        <feGaussianBlur in="SourceGraphic" stdDeviation="4.5" result="blur1" />
                        <feGaussianBlur in="SourceGraphic" stdDeviation="9" result="blur2" />
                        <feMerge>
                          <feMergeNode in="blur2" />
                          <feMergeNode in="blur1" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                    </defs>

                    <image
                      href="/hero_image1.png"
                      width="1433"
                      height="1098"
                    />

                    {/* Subtle continuous Pink-to-Blue track on the cloud white border */}
                    <path
                      d={SLIDE1_CLOUD_BORDER_PATH}
                      fill="none"
                      stroke="url(#cloudBorderNeonSlide1)"
                      strokeWidth="6.5"
                      strokeOpacity="0.24"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {/* Beam 1: Neon Pink Outer Bloom + Core */}
                    <path
                      d={SLIDE1_CLOUD_BORDER_PATH}
                      pathLength="1000"
                      fill="none"
                      stroke="url(#cloudPinkBeamSlide1)"
                      strokeWidth="12"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="230 770"
                      filter="url(#cloudBorderGlowSlide1)"
                      opacity="0.95"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        values="1000;0"
                        dur="3.2s"
                        repeatCount="indefinite"
                      />
                    </path>
                    <path
                      d={SLIDE1_CLOUD_BORDER_PATH}
                      pathLength="1000"
                      fill="none"
                      stroke="url(#cloudPinkBeamSlide1)"
                      strokeWidth="7.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="210 790"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        values="1000;0"
                        dur="3.2s"
                        repeatCount="indefinite"
                      />
                    </path>

                    {/* Beam 2: Electric Blue Outer Bloom + Core (opposite side of cloud) */}
                    <path
                      d={SLIDE1_CLOUD_BORDER_PATH}
                      pathLength="1000"
                      fill="none"
                      stroke="url(#cloudBlueBeamSlide1)"
                      strokeWidth="12"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="230 770"
                      filter="url(#cloudBorderGlowSlide1)"
                      opacity="0.95"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        values="500;-500"
                        dur="3.2s"
                        repeatCount="indefinite"
                      />
                    </path>
                    <path
                      d={SLIDE1_CLOUD_BORDER_PATH}
                      pathLength="1000"
                      fill="none"
                      stroke="url(#cloudBlueBeamSlide1)"
                      strokeWidth="7.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="210 790"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        values="500;-500"
                        dur="3.2s"
                        repeatCount="indefinite"
                      />
                    </path>

                    {/* White-Hot Specular Leading Edge Sparks */}
                    <path
                      d={SLIDE1_CLOUD_BORDER_PATH}
                      pathLength="1000"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="40 460 40 460"
                      filter="url(#cloudBorderGlowSlide1)"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        values="1000;0"
                        dur="3.2s"
                        repeatCount="indefinite"
                      />
                    </path>
                  </svg>
                </div>
              </div>
            </motion.div>
          ) : activeSlide === 1 ? (
            /* ════════════════════════════════════════════════════════════════════
               SLIDER 02 — WEDDING MEMORIES SHOWCASE (Same Font/Color/Button Style as Slide 1)
               ════════════════════════════════════════════════════════════════════ */
            <motion.div
              key="hero-slide-2"
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="w-full flex flex-col lg:flex-row items-center justify-between gap-6 lg:gap-2 xl:gap-4"
            >
              {/* ── Left Content Area (Exact Same Scale, Colors, Font Sizes & Button Style as Slide 1) ── */}
              <div className="w-full lg:w-[46%] xl:w-[46%] shrink-0 flex flex-col items-start justify-center text-left z-20">
                <div className="w-full max-w-[580px] xl:max-w-[660px] flex flex-col items-start">
                  {/* Announcement Badge — Exact Same Style as Slide 1 */}
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4 }}
                    className="inline-flex items-center gap-2.5 px-5 xl:px-6 py-2 xl:py-2.5 rounded-full border border-[#F20B78]/20 bg-gradient-to-r from-[#FFF0F6] via-[#FFF5F9] to-[#FCE7F3] text-[#C80D62] text-[13.5px] sm:text-[15px] lg:text-[16px] xl:text-[17.5px] font-bold w-fit mb-4 xl:mb-5 shadow-[0_4px_16px_rgba(242,11,120,0.08)]"
                  >
                    <svg
                      className="w-[18px] h-[18px] xl:w-[21px] xl:h-[21px] text-[#F20B78] shrink-0"
                      viewBox="0 0 20 20"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M9.5 2.5L11.4 7.1L16.3 7.5L12.6 10.7L13.7 15.5L9.5 12.9L5.3 15.5L6.4 10.7L2.7 7.5L7.6 7.1L9.5 2.5Z"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle cx="16.5" cy="3.5" r="1" fill="currentColor" />
                    </svg>
                    <span>Preserve Your Wedding Memories Forever</span>
                  </motion.div>

                  {/* Main Heading — Exact Same Font Size, Colors, Spark Rays & Gradient as Slide 1 */}
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.1 }}
                    className="w-full"
                  >
                    <h1 className="text-[clamp(2.25rem,3.65vw,4.3rem)] font-extrabold text-[#101B49] tracking-[-0.025em] leading-[1.11]">
                      {/* Line 1: Your Wedding + 3 Golden Spark Rays */}
                      <span className="whitespace-nowrap inline-flex items-center relative">
                        <span>Your Wedding</span>
                        <svg
                          className="w-10 h-10 sm:w-12 sm:h-12 xl:w-14 xl:h-14 text-[#FFB323] ml-3 xl:ml-4 -mt-3 xl:-mt-4 shrink-0 overflow-visible"
                          viewBox="0 0 48 44"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path
                            d="M6 22L13 4"
                            stroke="#FFB323"
                            strokeWidth="5.4"
                            strokeLinecap="round"
                          />
                          <path
                            d="M16 28L34 16"
                            stroke="#FFB323"
                            strokeWidth="5.4"
                            strokeLinecap="round"
                          />
                          <path
                            d="M20 37L40 37"
                            stroke="#FFB323"
                            strokeWidth="5.4"
                            strokeLinecap="round"
                          />
                        </svg>
                      </span>

                      {/* Line 2: Story in a */}
                      <span className="whitespace-nowrap block mt-0.5">
                        Story in a
                      </span>

                      {/* Line 3: Secure Space + Blue Curved Underline */}
                      <span className="block mt-0.5 relative w-fit whitespace-nowrap">
                        <span
                          style={{
                            backgroundImage:
                              "linear-gradient(90deg, #F20B78 0%, #F20B78 28%, #FF7A18 46%, #FFB323 57%, #229ED9 74%, #0284C7 100%)",
                          }}
                          className="bg-clip-text text-transparent inline-block pb-3 -mb-2 pr-1 font-extrabold"
                        >
                          Secure Space
                        </span>
                        <svg
                          className="absolute -bottom-1.5 xl:-bottom-2 left-[54%] w-[45%] h-3 xl:h-4 pointer-events-none overflow-visible"
                          viewBox="0 0 160 14"
                          fill="none"
                          preserveAspectRatio="none"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path
                            d="M4 10C48 3.5 112 3.5 156 10"
                            stroke="url(#weddingBlueUnderline)"
                            strokeWidth="4.8"
                            strokeLinecap="round"
                          />
                          <defs>
                            <linearGradient
                              id="weddingBlueUnderline"
                              x1="0%"
                              y1="0%"
                              x2="100%"
                              y2="0%"
                            >
                              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
                              <stop offset="50%" stopColor="#0EA5E9" stopOpacity="1" />
                              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.45" />
                            </linearGradient>
                          </defs>
                        </svg>
                      </span>
                    </h1>
                  </motion.div>

                  {/* CTA Buttons Row — Sized to prevent overlapping with right Wedding visual */}
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.25 }}
                    className="mt-6 xl:mt-8 flex flex-wrap sm:flex-nowrap items-center justify-start gap-3 xl:gap-4 w-full"
                  >
                    {/* Primary Button */}
                    <button
                      onClick={scrollToPricing}
                      className="group relative px-5 sm:px-6 xl:px-7 py-3.5 xl:py-4 rounded-full bg-gradient-to-r from-[#F20B78] via-[#9B2DEF] to-[#0EA5E9] text-white font-bold text-[clamp(0.9rem,1.02vw,1.14rem)] whitespace-nowrap shadow-[0_10px_26px_-4px_rgba(242,11,120,0.45)] hover:shadow-[0_14px_32px_-4px_rgba(242,11,120,0.58)] hover:scale-[1.02] active:scale-[0.99] transition-all flex items-center gap-2 cursor-pointer border-0 h-[50px] lg:h-[54px] xl:h-[58px] justify-center shrink-0"
                    >
                      <CloudUpload className="w-5 h-5 xl:w-5.5 xl:h-5.5 stroke-white stroke-[2.2] shrink-0" />
                      <span>Save Your Wedding Memories</span>
                      <ArrowRight
                        className="w-[17px] h-[17px] xl:w-[19px] xl:h-[19px] transition-transform group-hover:translate-x-1 shrink-0"
                        strokeWidth={2.4}
                      />
                    </button>
                  </motion.div>

                  {/* ── Feature Highlights — Exact Same 4 Squircle Cards & Font Sizes as Slide 1 ── */}
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.35 }}
                    id="features"
                    className="mt-7 xl:mt-9 pt-1 grid grid-cols-3 gap-3 sm:hidden w-full"
                  >
                    {featureItems.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col items-center text-center"
                      >
                        <div className="mb-1.5">{item.icon}</div>
                        <h2 className="text-[14px] font-extrabold text-[#101B49] tracking-tight m-0 leading-snug">
                          {item.title}
                        </h2>
                        <p className="text-[12px] text-slate-500 leading-[1.35] mt-0.5 m-0">
                          {item.description}
                        </p>
                      </div>
                    ))}
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.35 }}
                    className="hidden sm:flex items-start justify-between w-full mt-7 xl:mt-9 pt-1"
                  >
                    {featureItems.map((item, idx) => (
                      <div key={idx} className="contents">
                        <div className="flex flex-col items-center text-center shrink-0">
                          <div className="mb-2 xl:mb-2.5">{item.icon}</div>
                          <h2 className="text-[14.5px] lg:text-[15.5px] xl:text-[17.5px] font-extrabold text-[#101B49] tracking-tight m-0 leading-snug whitespace-nowrap">
                            {item.title}
                          </h2>
                          <p className="text-[12px] lg:text-[13px] xl:text-[14px] text-slate-500 leading-[1.38] mt-1 m-0 font-normal">
                            {item.description}
                          </p>
                        </div>
                        {idx < featureItems.length - 1 && (
                          <div className="h-16 xl:h-[72px] w-px bg-slate-200/90 self-center shrink-0 mx-1" />
                        )}
                      </div>
                    ))}
                  </motion.div>
                </div>
              </div>

              {/* ── Right Hero Visual Column (Wedding Memories Cloud Showcase — Shifted right to prevent button overlap, with exact Cloud Border Lighting Animation) ── */}
              <div className="w-full lg:w-[53%] xl:w-[54%] lg:ml-auto lg:-mr-6 xl:-mr-10 flex items-center justify-center lg:justify-end relative mt-4 lg:mt-0 z-10">
                <div className="relative w-full flex items-center justify-center lg:justify-end select-none">
                  <svg
                    viewBox="0 0 1433 1098"
                    preserveAspectRatio="xMaxYMid meet"
                    role="img"
                    aria-label="WebMyDrive Wedding Memories - Bride and groom with laptop, wedding album, and mobile cloud app"
                    className="w-full h-auto max-h-[540px] lg:max-h-[calc(100vh-115px)] xl:max-h-[calc(100vh-108px)] select-none pointer-events-none overflow-visible"
                  >
                    <defs>
                      <linearGradient id="cloudBorderNeonSlide2" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#00E5FF" />
                        <stop offset="45%" stopColor="#159DEB" />
                        <stop offset="100%" stopColor="#F20B78" />
                      </linearGradient>
                      <linearGradient id="cloudPinkBeamSlide2" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#FF55B8" />
                        <stop offset="50%" stopColor="#F20B78" />
                        <stop offset="100%" stopColor="#D6076A" />
                      </linearGradient>
                      <linearGradient id="cloudBlueBeamSlide2" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#38BDF8" />
                        <stop offset="50%" stopColor="#00E5FF" />
                        <stop offset="100%" stopColor="#159DEB" />
                      </linearGradient>
                      <filter id="cloudBorderGlowSlide2" x="-25%" y="-25%" width="150%" height="150%">
                        <feGaussianBlur in="SourceGraphic" stdDeviation="4.5" result="blur1" />
                        <feGaussianBlur in="SourceGraphic" stdDeviation="9" result="blur2" />
                        <feMerge>
                          <feMergeNode in="blur2" />
                          <feMergeNode in="blur1" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                    </defs>

                    <image
                      href="/Wedding Memories Cloud Showcase_hero_image.png?v=2"
                      width="1433"
                      height="1098"
                    />

                    {/* Subtle continuous Pink-to-Blue track on the cloud white border */}
                    <path
                      d={SLIDE2_CLOUD_BORDER_PATH}
                      fill="none"
                      stroke="url(#cloudBorderNeonSlide2)"
                      strokeWidth="7"
                      strokeOpacity="0.24"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {/* Beam 1: Neon Pink Outer Bloom + Core */}
                    <path
                      d={SLIDE2_CLOUD_BORDER_PATH}
                      pathLength="1000"
                      fill="none"
                      stroke="url(#cloudPinkBeamSlide2)"
                      strokeWidth="13"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="230 770"
                      filter="url(#cloudBorderGlowSlide2)"
                      opacity="0.95"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        values="1000;0"
                        dur="3.2s"
                        repeatCount="indefinite"
                      />
                    </path>
                    <path
                      d={SLIDE2_CLOUD_BORDER_PATH}
                      pathLength="1000"
                      fill="none"
                      stroke="url(#cloudPinkBeamSlide2)"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="210 790"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        values="1000;0"
                        dur="3.2s"
                        repeatCount="indefinite"
                      />
                    </path>

                    {/* Beam 2: Electric Blue Outer Bloom + Core (opposite side of cloud) */}
                    <path
                      d={SLIDE2_CLOUD_BORDER_PATH}
                      pathLength="1000"
                      fill="none"
                      stroke="url(#cloudBlueBeamSlide2)"
                      strokeWidth="13"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="230 770"
                      filter="url(#cloudBorderGlowSlide2)"
                      opacity="0.95"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        values="500;-500"
                        dur="3.2s"
                        repeatCount="indefinite"
                      />
                    </path>
                    <path
                      d={SLIDE2_CLOUD_BORDER_PATH}
                      pathLength="1000"
                      fill="none"
                      stroke="url(#cloudBlueBeamSlide2)"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="210 790"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        values="500;-500"
                        dur="3.2s"
                        repeatCount="indefinite"
                      />
                    </path>

                    {/* White-Hot Specular Leading Edge Sparks */}
                    <path
                      d={SLIDE2_CLOUD_BORDER_PATH}
                      pathLength="1000"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="40 460 40 460"
                      filter="url(#cloudBorderGlowSlide2)"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        values="1000;0"
                        dur="3.2s"
                        repeatCount="indefinite"
                      />
                    </path>
                  </svg>
                </div>
              </div>
            </motion.div>
          ) : activeSlide === 2 ? (
            /* ════════════════════════════════════════════════════════════════════
               SLIDER 03 — GRANDPARENTS & FAMILY MEMORIES SHOWCASE (Exact Same Design as Slide 2)
               ════════════════════════════════════════════════════════════════════ */
            <motion.div
              key="hero-slide-3"
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="w-full flex flex-col lg:flex-row items-center justify-between gap-6 lg:gap-2 xl:gap-4"
            >
              {/* ── Left Content Area (Exact Same Scale, Colors, Font Sizes & Button Style as Slide 2) ── */}
              <div className="w-full lg:w-[46%] xl:w-[46%] shrink-0 flex flex-col items-start justify-center text-left z-20">
                <div className="w-full max-w-[580px] xl:max-w-[660px] flex flex-col items-start">
                  {/* Announcement Badge — Exact Same Design as Slide 2 */}
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4 }}
                    className="inline-flex items-center gap-2.5 px-5 xl:px-6 py-2 xl:py-2.5 rounded-full border border-[#F20B78]/20 bg-gradient-to-r from-[#FFF0F6] via-[#FFF5F9] to-[#FCE7F3] text-[#C80D62] text-[13.5px] sm:text-[15px] lg:text-[16px] xl:text-[17.5px] font-bold w-fit mb-4 xl:mb-5 shadow-[0_4px_16px_rgba(242,11,120,0.08)]"
                  >
                    <svg
                      className="w-[18px] h-[18px] xl:w-[21px] xl:h-[21px] text-[#F20B78] shrink-0"
                      viewBox="0 0 20 20"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M9.5 2.5L11.4 7.1L16.3 7.5L12.6 10.7L13.7 15.5L9.5 12.9L5.3 15.5L6.4 10.7L2.7 7.5L7.6 7.1L9.5 2.5Z"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle cx="16.5" cy="3.5" r="1" fill="currentColor" />
                    </svg>
                    <span>Family Memories, Forever Safe</span>
                  </motion.div>

                  {/* Main Heading — Unified Font Size across all 4 Hero Slides */}
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.1 }}
                    className="w-full"
                  >
                    <h1 className="text-[clamp(2.25rem,3.65vw,4.3rem)] font-extrabold text-[#101B49] tracking-[-0.025em] leading-[1.11]">
                      {/* Line 1: Their Laughter, + 3 Golden Spark Rays */}
                      <span className="whitespace-nowrap inline-flex items-center relative">
                        <span>Their Laughter,</span>
                        <svg
                          className="w-10 h-10 sm:w-12 sm:h-12 xl:w-14 xl:h-14 text-[#FFB323] ml-3 xl:ml-4 -mt-3 xl:-mt-4 shrink-0 overflow-visible"
                          viewBox="0 0 48 44"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path
                            d="M6 22L13 4"
                            stroke="#FFB323"
                            strokeWidth="5.4"
                            strokeLinecap="round"
                          />
                          <path
                            d="M16 28L34 16"
                            stroke="#FFB323"
                            strokeWidth="5.4"
                            strokeLinecap="round"
                          />
                          <path
                            d="M20 37L40 37"
                            stroke="#FFB323"
                            strokeWidth="5.4"
                            strokeLinecap="round"
                          />
                        </svg>
                      </span>

                      {/* Line 2: Special Moments */}
                      <span className="whitespace-nowrap block mt-0.5">
                        Special Moments
                      </span>

                      {/* Line 3: A Forever Home. + Blue Curved Underline */}
                      <span className="block mt-0.5 relative w-fit whitespace-nowrap">
                        <span
                          style={{
                            backgroundImage:
                              "linear-gradient(90deg, #F20B78 0%, #F20B78 28%, #FF7A18 46%, #FFB323 57%, #229ED9 74%, #0284C7 100%)",
                          }}
                          className="bg-clip-text text-transparent inline-block pb-3 -mb-2 pr-1 font-extrabold"
                        >
                          A Forever Home.
                        </span>
                        <svg
                          className="absolute -bottom-1.5 xl:-bottom-2 left-[52%] w-[46%] h-3 xl:h-4 pointer-events-none overflow-visible"
                          viewBox="0 0 160 14"
                          fill="none"
                          preserveAspectRatio="none"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path
                            d="M4 10C48 3.5 112 3.5 156 10"
                            stroke="url(#familyBlueUnderline)"
                            strokeWidth="4.8"
                            strokeLinecap="round"
                          />
                          <defs>
                            <linearGradient
                              id="familyBlueUnderline"
                              x1="0%"
                              y1="0%"
                              x2="100%"
                              y2="0%"
                            >
                              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
                              <stop offset="50%" stopColor="#0EA5E9" stopOpacity="1" />
                              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.45" />
                            </linearGradient>
                          </defs>
                        </svg>
                      </span>
                    </h1>
                  </motion.div>

                  {/* CTA Buttons Row — Exact Same Design & Sizes as Slide 2 */}
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.25 }}
                    className="mt-6 xl:mt-8 flex flex-wrap sm:flex-nowrap items-center justify-start gap-3 xl:gap-4 w-full"
                  >
                    {/* Primary Button */}
                    <button
                      onClick={scrollToPricing}
                      className="group relative px-5 sm:px-6 xl:px-7 py-3.5 xl:py-4 rounded-full bg-gradient-to-r from-[#F20B78] via-[#9B2DEF] to-[#0EA5E9] text-white font-bold text-[clamp(0.9rem,1.02vw,1.14rem)] whitespace-nowrap shadow-[0_10px_26px_-4px_rgba(242,11,120,0.45)] hover:shadow-[0_14px_32px_-4px_rgba(242,11,120,0.58)] hover:scale-[1.02] active:scale-[0.99] transition-all flex items-center gap-2 cursor-pointer border-0 h-[50px] lg:h-[54px] xl:h-[58px] justify-center shrink-0"
                    >
                      <CloudUpload className="w-5 h-5 xl:w-5.5 xl:h-5.5 stroke-white stroke-[2.2] shrink-0" />
                      <span>Save Your Family Memories</span>
                      <ArrowRight
                        className="w-[17px] h-[17px] xl:w-[19px] xl:h-[19px] transition-transform group-hover:translate-x-1 shrink-0"
                        strokeWidth={2.4}
                      />
                    </button>
                  </motion.div>

                  {/* ── Feature Highlights — Exact Same Squircle Cards & Font Sizes as Slide 2 ── */}
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.35 }}
                    id="features"
                    className="mt-7 xl:mt-9 pt-1 grid grid-cols-3 gap-3 sm:hidden w-full"
                  >
                    {featureItems.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col items-center text-center"
                      >
                        <div className="mb-1.5">{item.icon}</div>
                        <h2 className="text-[14px] font-extrabold text-[#101B49] tracking-tight m-0 leading-snug">
                          {item.title}
                        </h2>
                        <p className="text-[12px] text-slate-500 leading-[1.35] mt-0.5 m-0">
                          {item.description}
                        </p>
                      </div>
                    ))}
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.35 }}
                    className="hidden sm:flex items-start justify-between w-full mt-7 xl:mt-9 pt-1"
                  >
                    {featureItems.map((item, idx) => (
                      <div key={idx} className="contents">
                        <div className="flex flex-col items-center text-center shrink-0">
                          <div className="mb-2 xl:mb-2.5">{item.icon}</div>
                          <h2 className="text-[14.5px] lg:text-[15.5px] xl:text-[17.5px] font-extrabold text-[#101B49] tracking-tight m-0 leading-snug whitespace-nowrap">
                            {item.title}
                          </h2>
                          <p className="text-[12px] lg:text-[13px] xl:text-[14px] text-slate-500 leading-[1.38] mt-1 m-0 font-normal">
                            {item.description}
                          </p>
                        </div>
                        {idx < featureItems.length - 1 && (
                          <div className="h-16 xl:h-[72px] w-px bg-slate-200/90 self-center shrink-0 mx-1" />
                        )}
                      </div>
                    ))}
                  </motion.div>
                </div>
              </div>

              {/* ── Right Hero Visual Column (Grandparents & Family Memories — Updated Image) ── */}
              <div className="w-full lg:w-[53%] xl:w-[54%] lg:ml-auto lg:-mr-6 xl:-mr-10 flex items-center justify-center lg:justify-end relative mt-4 lg:mt-0 z-10">
                <div className="relative w-full flex items-center justify-center lg:justify-end select-none">
                  <img
                    src="/Elderly Couple with Family Memories_hero_image.png?v=2"
                    alt="WebMyDrive Grandparents and Family Memories - Elderly couple with tablet cloud upload, vintage radio, and glowing family filmstrip"
                    className="w-full h-auto max-h-[540px] lg:max-h-[calc(100vh-115px)] xl:max-h-[calc(100vh-108px)] object-contain object-right select-none pointer-events-none"
                    loading="eager"
                  />
                </div>
              </div>
            </motion.div>
          ) : (
            /* ════════════════════════════════════════════════════════════════════
               SLIDER 04 — CLOUD STORAGE ALMOST FULL (Exact Copy of Slide 1 Layout & Styling)
               ════════════════════════════════════════════════════════════════════ */
            <motion.div
              key="hero-slide-4"
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="w-full flex flex-col lg:flex-row items-center justify-between gap-6 lg:gap-2 xl:gap-4"
            >
              {/* ── Left Content Area (Exact Same Copy & Scale as Slide 1) ── */}
              <div className="w-full lg:w-[46%] xl:w-[46%] shrink-0 flex flex-col items-start justify-center text-left z-20">
                <div className="w-full max-w-[580px] xl:max-w-[660px] flex flex-col items-start">
                  {/* Announcement Badge — Exact Same Style as Slide 1 */}
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4 }}
                    className="inline-flex items-center gap-2.5 px-5 xl:px-6 py-2 xl:py-2.5 rounded-full border border-[#F20B78]/20 bg-gradient-to-r from-[#FFF0F6] via-[#FFF5F9] to-[#FCE7F3] text-[#C80D62] text-[13.5px] sm:text-[15px] lg:text-[16px] xl:text-[17.5px] font-bold w-fit mb-4 xl:mb-5 shadow-[0_4px_16px_rgba(242,11,120,0.08)]"
                  >
                    <svg
                      className="w-[18px] h-[18px] xl:w-[21px] xl:h-[21px] text-[#F20B78] shrink-0"
                      viewBox="0 0 20 20"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M9.5 2.5L11.4 7.1L16.3 7.5L12.6 10.7L13.7 15.5L9.5 12.9L5.3 15.5L6.4 10.7L2.7 7.5L7.6 7.1L9.5 2.5Z"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle cx="16.5" cy="3.5" r="1" fill="currentColor" />
                    </svg>
                    <span>Never Delete Your Precious Memories</span>
                  </motion.div>

                  {/* Main Heading — Exact Writeup from Reference Image with Slide 1 Font Size, Spark Rays & Gradient */}
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.1 }}
                    className="w-full"
                  >
                    <h1 className="text-[clamp(2.25rem,3.65vw,4.3rem)] font-extrabold text-[#101B49] tracking-[-0.025em] leading-[1.11]">
                      {/* Line 1: Which Memory + 3 Golden Spark Rays */}
                      <span className="whitespace-nowrap inline-flex items-center relative">
                        <span>Which Memory</span>
                        <svg
                          className="w-10 h-10 sm:w-12 sm:h-12 xl:w-14 xl:h-14 text-[#FFB323] ml-3 xl:ml-4 -mt-3 xl:-mt-4 shrink-0 overflow-visible"
                          viewBox="0 0 48 44"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path
                            d="M6 22L13 4"
                            stroke="#FFB323"
                            strokeWidth="5.4"
                            strokeLinecap="round"
                          />
                          <path
                            d="M16 28L34 16"
                            stroke="#FFB323"
                            strokeWidth="5.4"
                            strokeLinecap="round"
                          />
                          <path
                            d="M20 37L40 37"
                            stroke="#FFB323"
                            strokeWidth="5.4"
                            strokeLinecap="round"
                          />
                        </svg>
                      </span>

                      {/* Line 2: Will You Delete */}
                      <span className="whitespace-nowrap block mt-0.5">
                        Will You Delete
                      </span>

                      {/* Line 3: To Make Room Today? + Blue Curved Underline */}
                      <span className="block mt-0.5 relative w-fit whitespace-nowrap">
                        <span
                          style={{
                            backgroundImage:
                              "linear-gradient(90deg, #F20B78 0%, #F20B78 28%, #FF7A18 46%, #FFB323 57%, #229ED9 74%, #0284C7 100%)",
                          }}
                          className="bg-clip-text text-transparent inline-block pb-3 -mb-2 pr-1 font-extrabold"
                        >
                          To Make Room Today?
                        </span>
                        <svg
                          className="absolute -bottom-1.5 xl:-bottom-2 left-[52%] w-[47%] h-3 xl:h-4 pointer-events-none overflow-visible"
                          viewBox="0 0 160 14"
                          fill="none"
                          preserveAspectRatio="none"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path
                            d="M4 10C48 3.5 112 3.5 156 10"
                            stroke="url(#storageBlueUnderline)"
                            strokeWidth="4.8"
                            strokeLinecap="round"
                          />
                          <defs>
                            <linearGradient
                              id="storageBlueUnderline"
                              x1="0%"
                              y1="0%"
                              x2="100%"
                              y2="0%"
                            >
                              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
                              <stop offset="50%" stopColor="#0EA5E9" stopOpacity="1" />
                              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.45" />
                            </linearGradient>
                          </defs>
                        </svg>
                      </span>
                    </h1>
                  </motion.div>

                  {/* CTA Buttons Row — Exact Copy of Slide 1 */}
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.25 }}
                    className="mt-6 xl:mt-8 flex flex-wrap sm:flex-nowrap items-center justify-start gap-3 xl:gap-4 w-full"
                  >
                    {/* Primary Button */}
                    <button
                      onClick={scrollToPricing}
                      className="group relative px-5 sm:px-6 xl:px-7 py-3.5 xl:py-4 rounded-full bg-gradient-to-r from-[#F20B78] via-[#9B2DEF] to-[#0EA5E9] text-white font-bold text-[clamp(0.9rem,1.02vw,1.14rem)] whitespace-nowrap shadow-[0_10px_26px_-4px_rgba(242,11,120,0.45)] hover:shadow-[0_14px_32px_-4px_rgba(242,11,120,0.58)] hover:scale-[1.02] active:scale-[0.99] transition-all flex items-center gap-2 cursor-pointer border-0 h-[50px] lg:h-[54px] xl:h-[58px] justify-center shrink-0"
                    >
                      <CloudUpload className="w-5 h-5 xl:w-5.5 xl:h-5.5 stroke-white stroke-[2.2] shrink-0" />
                      <span>Start Saving Memories</span>
                      <ArrowRight
                        className="w-[17px] h-[17px] xl:w-[19px] xl:h-[19px] transition-transform group-hover:translate-x-1 shrink-0"
                        strokeWidth={2.4}
                      />
                    </button>
                  </motion.div>

                  {/* ── Feature Highlights — Exact Copy of Slide 1 ── */}
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.35 }}
                    id="features"
                    className="mt-7 xl:mt-9 pt-1 grid grid-cols-3 gap-3 sm:hidden w-full"
                  >
                    {featureItems.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col items-center text-center"
                      >
                        <div className="mb-1.5">{item.icon}</div>
                        <h2 className="text-[14px] font-extrabold text-[#101B49] tracking-tight m-0 leading-snug">
                          {item.title}
                        </h2>
                        <p className="text-[12px] text-slate-500 leading-[1.35] mt-0.5 m-0">
                          {item.description}
                        </p>
                      </div>
                    ))}
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.35 }}
                    className="hidden sm:flex items-start justify-between w-full mt-7 xl:mt-9 pt-1"
                  >
                    {featureItems.map((item, idx) => (
                      <div key={idx} className="contents">
                        <div className="flex flex-col items-center text-center shrink-0">
                          <div className="mb-2 xl:mb-2.5">{item.icon}</div>
                          <h2 className="text-[14.5px] lg:text-[15.5px] xl:text-[17.5px] font-extrabold text-[#101B49] tracking-tight m-0 leading-snug whitespace-nowrap">
                            {item.title}
                          </h2>
                          <p className="text-[12px] lg:text-[13px] xl:text-[14px] text-slate-500 leading-[1.38] mt-1 m-0 font-normal">
                            {item.description}
                          </p>
                        </div>
                        {idx < featureItems.length - 1 && (
                          <div className="h-16 xl:h-[72px] w-px bg-slate-200/90 self-center shrink-0 mx-1" />
                        )}
                      </div>
                    ))}
                  </motion.div>
                </div>
              </div>

              {/* ── Right Hero Visual Column (Cloud Storage Almost Full — Exact Same Sizing & Cloud Border Lighting as Slide 1) ── */}
              <div className="w-full lg:w-[53%] xl:w-[54%] lg:ml-auto lg:-mr-6 xl:-mr-10 flex items-center justify-center lg:justify-end relative mt-4 lg:mt-0 z-10">
                <div className="relative w-full flex items-center justify-center lg:justify-end select-none">
                  <svg
                    viewBox="0 0 1536 1024"
                    preserveAspectRatio="xMaxYMid meet"
                    role="img"
                    aria-label="WebMyDrive Cloud Storage Almost Full - Couple checking smartphone storage full alert with 500 GB to 100 TB cloud backup"
                    className="w-full h-auto max-h-[540px] lg:max-h-[calc(100vh-115px)] xl:max-h-[calc(100vh-108px)] select-none pointer-events-none overflow-visible"
                  >
                    <defs>
                      <linearGradient id="cloudBorderNeonSlide4" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#00E5FF" />
                        <stop offset="45%" stopColor="#159DEB" />
                        <stop offset="100%" stopColor="#F20B78" />
                      </linearGradient>
                      <linearGradient id="cloudPinkBeamSlide4" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#FF55B8" />
                        <stop offset="50%" stopColor="#F20B78" />
                        <stop offset="100%" stopColor="#D6076A" />
                      </linearGradient>
                      <linearGradient id="cloudBlueBeamSlide4" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#38BDF8" />
                        <stop offset="50%" stopColor="#00E5FF" />
                        <stop offset="100%" stopColor="#159DEB" />
                      </linearGradient>
                      <filter id="cloudBorderGlowSlide4" x="-25%" y="-25%" width="150%" height="150%">
                        <feGaussianBlur in="SourceGraphic" stdDeviation="4.5" result="blur1" />
                        <feGaussianBlur in="SourceGraphic" stdDeviation="9" result="blur2" />
                        <feMerge>
                          <feMergeNode in="blur2" />
                          <feMergeNode in="blur1" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                    </defs>

                    <image
                      href="/Cloud Storage Almost Full_hero_image.png"
                      width="1536"
                      height="1024"
                    />

                    {/* Subtle continuous Pink-to-Blue track on the cloud white border */}
                    <path
                      d={SLIDE4_CLOUD_BORDER_PATH}
                      fill="none"
                      stroke="url(#cloudBorderNeonSlide4)"
                      strokeWidth="7"
                      strokeOpacity="0.24"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {/* Beam 1: Neon Pink Outer Bloom + Core */}
                    <path
                      d={SLIDE4_CLOUD_BORDER_PATH}
                      pathLength="1000"
                      fill="none"
                      stroke="url(#cloudPinkBeamSlide4)"
                      strokeWidth="13"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="230 770"
                      filter="url(#cloudBorderGlowSlide4)"
                      opacity="0.95"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        values="1000;0"
                        dur="3.2s"
                        repeatCount="indefinite"
                      />
                    </path>
                    <path
                      d={SLIDE4_CLOUD_BORDER_PATH}
                      pathLength="1000"
                      fill="none"
                      stroke="url(#cloudPinkBeamSlide4)"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="210 790"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        values="1000;0"
                        dur="3.2s"
                        repeatCount="indefinite"
                      />
                    </path>

                    {/* Beam 2: Electric Blue Outer Bloom + Core (opposite side of cloud) */}
                    <path
                      d={SLIDE4_CLOUD_BORDER_PATH}
                      pathLength="1000"
                      fill="none"
                      stroke="url(#cloudBlueBeamSlide4)"
                      strokeWidth="13"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="230 770"
                      filter="url(#cloudBorderGlowSlide4)"
                      opacity="0.95"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        values="500;-500"
                        dur="3.2s"
                        repeatCount="indefinite"
                      />
                    </path>
                    <path
                      d={SLIDE4_CLOUD_BORDER_PATH}
                      pathLength="1000"
                      fill="none"
                      stroke="url(#cloudBlueBeamSlide4)"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="210 790"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        values="500;-500"
                        dur="3.2s"
                        repeatCount="indefinite"
                      />
                    </path>

                    {/* White-Hot Specular Leading Edge Sparks */}
                    <path
                      d={SLIDE4_CLOUD_BORDER_PATH}
                      pathLength="1000"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="40 460 40 460"
                      filter="url(#cloudBorderGlowSlide4)"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        values="1000;0"
                        dur="3.2s"
                        repeatCount="indefinite"
                      />
                    </path>
                  </svg>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Bottom Full-Width Footer Bar of Hero: Carousel Indicators in the Wave Valley ── */}
      <div className="relative w-full shrink-0 pb-4 sm:pb-5 xl:pb-6 pt-2 z-20 flex items-center justify-center">
        <div className="flex items-center justify-center gap-3 bg-white/80 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-slate-200/80 shadow-sm">
          <button
            type="button"
            onClick={prevSlide}
            aria-label="Previous Slide"
            className="w-7 h-7 rounded-full hover:bg-slate-100 active:scale-95 text-slate-500 hover:text-[#F20B78] flex items-center justify-center transition-all cursor-pointer border-0 bg-transparent p-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center justify-center gap-2">
            {[0, 1, 2, 3].map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => goToSlide(idx)}
                aria-label={`Slide ${idx + 1}`}
                className={`transition-all duration-300 cursor-pointer border-0 p-0 ${
                  activeSlide === idx
                    ? "w-8 h-2.5 rounded-full bg-[#F20B78] shadow-sm"
                    : "w-2.5 h-2.5 rounded-full bg-[#D8D4F2] hover:bg-purple-300"
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={nextSlide}
            aria-label="Next Slide"
            className="w-7 h-7 rounded-full hover:bg-slate-100 active:scale-95 text-slate-500 hover:text-[#F20B78] flex items-center justify-center transition-all cursor-pointer border-0 bg-transparent p-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ── Video Walkthrough Modal ── */}
      {videoModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setVideoModalOpen(false)}
        >
          <div
            className="relative w-full max-w-3xl bg-white rounded-3xl overflow-hidden shadow-2xl p-6 sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setVideoModalOpen(false)}
              className="absolute top-4 right-4 p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors border-0 cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-pink-50 flex items-center justify-center text-[#F20B78]">
                <Play className="w-4 h-4 fill-[#F20B78]" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#101B49] m-0">
                  {isSlide4
                    ? "How WebMyDrive Frees Up Your Phone & Device Storage"
                    : isSlide3
                      ? "How WebMyDrive Preserves Your Family Memories"
                      : isSlide2
                        ? "How WebMyDrive Preserves Your Wedding Story"
                        : "How WebMyDrive Preserves Your Child’s Journey"}
                </h3>
                <p className="text-xs text-slate-500 m-0">
                  Safe, private, and automated cloud backup for every milestone
                </p>
              </div>
            </div>

            <div className="aspect-video w-full rounded-2xl bg-slate-900 flex flex-col items-center justify-center text-white relative overflow-hidden border border-slate-200">
              <div className="text-center p-6">
                <div className="w-16 h-16 rounded-full bg-gradient-to-r from-[#F20B78] to-[#159DEB] flex items-center justify-center mx-auto mb-4 shadow-lg">
                  <Play className="w-7 h-7 text-white fill-white ml-1" />
                </div>
                <h4 className="text-base font-bold mb-1">
                  {isSlide4
                    ? "WebMyDrive Cloud Storage Expansion Walkthrough"
                    : isSlide3
                      ? "WebMyDrive Family Memories Walkthrough"
                      : isSlide2
                        ? "WebMyDrive Wedding Memories Walkthrough"
                        : "WebMyDrive Childhood Memories Walkthrough"}
                </h4>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  See how WebMyDrive organizes 4K photos, videos, and milestones
                  safely in your dedicated cloud vault.
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => setVideoModalOpen(false)}
                className="px-5 py-2 rounded-full border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 border-0 cursor-pointer"
              >
                Close
              </button>
              <button
                onClick={() => {
                  setVideoModalOpen(false);
                  scrollToPricing();
                }}
                className="px-6 py-2 rounded-full bg-gradient-to-r from-[#F20B78] to-[#159DEB] text-white text-sm font-bold shadow-md cursor-pointer border-0"
              >
                Explore Plans
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

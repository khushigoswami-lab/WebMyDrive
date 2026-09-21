/**
 * WmdLogo — Accurate SVG replica of the WebMyDrive logo
 */
export function WmdLogo({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
    const iconHeights = { sm: 38, md: 50, lg: 68 };
    const textSizes = { sm: "text-xl sm:text-2xl", md: "text-2xl sm:text-3xl", lg: "text-4xl sm:text-5xl" };
    const h = iconHeights[size];

    return (
        <div className="flex items-center gap-2 select-none shrink-0">
            <img
                src={`${import.meta.env.BASE_URL}Logo-2.png`}
                alt="WebMyDrive"
                style={{ height: h }}
                className="w-auto object-contain shrink-0 py-0.5"
            />

            {/* "WebMyDrive" brand name beside the icon */}
            <span
                className={`font-bold ${textSizes[size]}`}
                style={{ color: "#12b5e5", letterSpacing: "-0.5px", fontFamily: "Arial, Helvetica, sans-serif" }}
            >
                WebMyDrive
            </span>
        </div>
    );
}

/**
 * WmdLogo — Accurate SVG replica of the WebMyDrive logo
 */
interface WmdLogoProps {
    size?: "sm" | "md" | "lg" | "xl" | "header" | "footer";
    className?: string;
    headerOverflow?: boolean;
}

export function WmdLogo({ size = "md", className = "", headerOverflow = false }: WmdLogoProps) {
    if (size === "header" || headerOverflow) {
        return (
            <div className={`flex items-center select-none shrink-0 overflow-visible relative ${className}`}>
                <img
                    src={`${import.meta.env.BASE_URL}Logo-2.png`}
                    alt="WebMyDrive"
                    className="h-[58px] sm:h-[72px] md:h-[78px] w-auto object-contain shrink-0 -mt-5 sm:-mt-6 md:-mt-7 -mb-2 relative -top-1.5 sm:-top-2 select-none filter drop-shadow-[0_2px_8px_rgba(0,0,0,0.06)]"
                />
            </div>
        );
    }

    if (size === "footer") {
        return (
            <div className={`flex items-center select-none shrink-0 ${className}`}>
                <img
                    src={`${import.meta.env.BASE_URL}Logo-2.png`}
                    alt="WebMyDrive"
                    className="h-[68px] sm:h-[80px] w-auto object-contain shrink-0 py-0.5 filter drop-shadow-[0_2px_12px_rgba(0,0,0,0.2)]"
                />
            </div>
        );
    }

    const iconHeights: Record<string, number> = { sm: 38, md: 50, lg: 68, xl: 82 };
    const h = iconHeights[size] || 50;

    return (
        <div className={`flex items-center select-none shrink-0 ${className}`}>
            <img
                src={`${import.meta.env.BASE_URL}Logo-2.png`}
                alt="WebMyDrive"
                style={{ height: h }}
                className="w-auto object-contain shrink-0 py-0.5"
            />
        </div>
    );
}

/**
 * WmdLogo — Accurate WebMyDrive logo component using the official asset
 */
interface WmdLogoProps {
    size?: "sm" | "md" | "lg" | "xl" | "header" | "footer";
    className?: string;
    headerOverflow?: boolean;
}

export function WmdLogo({ size = "md", className = "", headerOverflow = false }: WmdLogoProps) {
    if (size === "header" || headerOverflow) {
        return (
            <div className={`flex items-center justify-center select-none shrink-0 relative ${className}`}>
                <img
                    src={`${import.meta.env.BASE_URL}Logo-2.png`}
                    alt="WebMyDrive"
                    className="h-[44px] sm:h-[48px] lg:h-[52px] xl:h-[56px] w-auto object-contain shrink-0 select-none"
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

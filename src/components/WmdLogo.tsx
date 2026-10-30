/**
 * WmdLogo — Accurate SVG replica of the WebMyDrive logo
 */
export function WmdLogo({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
    const iconHeights = { sm: 38, md: 50, lg: 68 };
    const h = iconHeights[size];

    return (
        <div className="flex items-center select-none shrink-0">
            <img
                src={`${import.meta.env.BASE_URL}Logo-2.png`}
                alt="WebMyDrive"
                style={{ height: h }}
                className="w-auto object-contain shrink-0 py-0.5"
            />
        </div>
    );
}

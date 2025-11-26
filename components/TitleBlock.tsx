
import React from 'react';

interface TitleBlockProps {
    sheetTitle: string; // Dynamic Title
    scale?: string;
    sheetNumber?: string;
    width: number; // in pixels
    height: number; // in pixels
    orientation?: 'portrait' | 'landscape';

    // Project Metadata
    projectName: string;
    projectAddress: string;
    jobNumber: string;
    date: string;
    drawnBy: string;
    checkedBy: string;
}

const TitleBlock: React.FC<TitleBlockProps> = ({
    sheetTitle,
    scale = "N.T.S.",
    sheetNumber = "1",
    width,
    height,
    projectName,
    projectAddress,
    jobNumber,
    date,
    drawnBy,
    checkedBy
}) => {
    // --- CONFIGURATION ---
    const margin = 40; // Outer margin for the border
    const tbHeight = 100; // Fixed height for the bottom title strip

    // Frame Boundaries
    const frameX = margin;
    const frameY = margin;
    const frameW = width - (margin * 2);
    const frameH = height - (margin * 2);

    const tbY = frameY + frameH - tbHeight;

    // --- COLUMN LAYOUT ---
    // Optimized for Portrait (8.5x11) constraints while looking good on Landscape
    const colLogoW = 150; // Reduced slightly to give space to text
    const colRevW = 60;   // Minimal width for simple revision list
    const colMetaW = 160; // Standard width for grid
    const colProjectW = frameW - colLogoW - colRevW - colMetaW; // Flexible remainder

    const xLogo = frameX;
    const xRev = xLogo + colLogoW;
    const xProject = xRev + colRevW;
    const xMeta = xProject + colProjectW;

    // Common Styles
    const fontMain = "'Roboto', 'Arial', sans-serif";
    const colorLine = "#000000";
    const colorTextPrimary = "#000000";
    const colorTextSecondary = "#444444";
    const colorTextMuted = "#666666";
    const strokeThick = 2.0;
    const strokeMed = 1.0;
    const strokeThin = 0.5;

    return (
        <g className="select-none" style={{ fontFamily: fontMain, textTransform: 'uppercase' }}>

            {/* --- 1. SHEET BORDERS --- */}
            {/* Main Sheet Background (Transparent) */}
            <rect x="0" y="0" width={width} height={height} fill="none" stroke="none" />

            {/* Outer Paper Edge Guide (Light Gray) */}
            <rect x="0" y="0" width={width} height={height} fill="none" stroke="#e2e8f0" strokeWidth="1" />

            {/* Heavy Outer Border */}
            <rect x={frameX} y={frameY} width={frameW} height={frameH} fill="none" stroke={colorLine} strokeWidth={strokeThick} />

            {/* Inner Border (Double Line Effect) */}
            <rect x={frameX + 3} y={frameY + 3} width={frameW - 6} height={frameH - 6} fill="none" stroke={colorLine} strokeWidth={strokeThin} />


            {/* --- 2. TITLE BLOCK STRIP BACKGROUND --- */}
            <rect x={frameX} y={tbY} width={frameW} height={tbHeight} fill="white" stroke="none" />
            <line x1={frameX} y1={tbY} x2={frameX + frameW} y2={tbY} stroke={colorLine} strokeWidth={strokeThick} />


            {/* --- 3. VERTICAL DIVIDERS --- */}
            <line x1={xRev} y1={tbY} x2={xRev} y2={frameY + frameH} stroke={colorLine} strokeWidth={strokeMed} />
            <line x1={xProject} y1={tbY} x2={xProject} y2={frameY + frameH} stroke={colorLine} strokeWidth={strokeMed} />
            <line x1={xMeta} y1={tbY} x2={xMeta} y2={frameY + frameH} stroke={colorLine} strokeWidth={strokeMed} />


            {/* --- COL 1: CONSULTANT / LOGO --- */}
            <g transform={`translate(${xLogo}, ${tbY})`}>
                {/* Centered Logo Group */}
                <g transform={`translate(${colLogoW / 2}, 30)`}>
                    {/* Simple Logo Icon */}
                    <rect x="-12" y="-12" width="24" height="24" fill="#0f172a" />
                    <path d="M 12 -12 L -12 12" stroke="white" strokeWidth="2" />

                    <text x="18" y="0" dominantBaseline="middle" fontSize="18" fontWeight="900" fill={colorTextPrimary} letterSpacing="-0.5">ACME</text>
                </g>

                <text x={colLogoW / 2} y="52" textAnchor="middle" fontSize="8" fontWeight="bold" fill={colorTextSecondary} letterSpacing="2">HYDROGEOLOGY</text>

                {/* Address Block - Centered */}
                <g transform="translate(0, 70)">
                    <text x={colLogoW / 2} y="0" textAnchor="middle" fontSize="6.5" fill={colorTextSecondary} fontFamily="monospace" style={{ textTransform: 'none' }}>123 Aquifer Lane</text>
                    <text x={colLogoW / 2} y="10" textAnchor="middle" fontSize="6.5" fill={colorTextSecondary} fontFamily="monospace" style={{ textTransform: 'none' }}>Santa Rosa, CA 95401</text>
                    <text x={colLogoW / 2} y="20" textAnchor="middle" fontSize="6.5" fill={colorTextSecondary} fontFamily="monospace" style={{ textTransform: 'none' }}>www.acmehydro.com</text>
                </g>
            </g>


            {/* --- COL 2: REVISION SCHEDULE --- */}
            <g transform={`translate(${xRev}, ${tbY})`}>
                {/* Header */}
                <rect x="0" y="0" width={colRevW} height="15" fill="#e2e8f0" />
                <line x1="0" y1="15" x2={colRevW} y2="15" stroke={colorLine} strokeWidth={strokeThin} />
                <text x={colRevW / 2} y="8" textAnchor="middle" dominantBaseline="middle" fontSize="6" fontWeight="bold" fill={colorTextPrimary} letterSpacing="0.5">REVISIONS</text>

                {/* Row 1 */}
                <line x1="0" y1="43" x2={colRevW} y2="43" stroke={colorLine} strokeWidth={strokeThin} strokeDasharray="2,2" />
                <g transform="translate(0, 29)">
                    <text x={colRevW / 2} y="0" textAnchor="middle" dominantBaseline="middle" fontSize="7" fontWeight="bold">1</text>
                    <text x={colRevW / 2} y="10" textAnchor="middle" dominantBaseline="middle" fontSize="5" fill={colorTextSecondary}>11/20/23</text>
                </g>

                {/* Row 2 */}
                <line x1="0" y1="71" x2={colRevW} y2="71" stroke={colorLine} strokeWidth={strokeThin} strokeDasharray="2,2" />
            </g>


            {/* --- COL 3: PROJECT INFORMATION --- */}
            <g transform={`translate(${xProject}, ${tbY})`}>
                {/* Project Title Section */}
                <g transform="translate(15, 12)">
                    <text x="0" y="0" fontSize="6" fontWeight="bold" fill={colorTextMuted} letterSpacing="1">PROJECT</text>
                    <text x="0" y="16" fontSize="14" fontWeight="bold" fill={colorTextPrimary}>{projectName}</text>
                    <text x="0" y="28" fontSize="9" fill={colorTextSecondary}>{projectAddress}</text>
                </g>

                {/* Divider */}
                <line x1="0" y1="45" x2={colProjectW} y2="45" stroke={colorLine} strokeWidth={strokeThin} />

                {/* Sheet Title Section */}
                <g transform="translate(15, 58)">
                    <text x="0" y="0" fontSize="6" fontWeight="bold" fill={colorTextMuted} letterSpacing="1">SHEET TITLE</text>
                    <text x="0" y="20" fontSize="16" fontWeight="bold" fill={colorTextPrimary}>{sheetTitle}</text>
                </g>
            </g>


            {/* --- COL 4: METADATA GRID --- */}
            <g transform={`translate(${xMeta}, ${tbY})`}>
                {/* Grid Lines */}
                <line x1={colMetaW / 2} y1="0" x2={colMetaW / 2} y2={tbHeight - 34} stroke={colorLine} strokeWidth={strokeThin} /> {/* Vert Split Top */}
                <line x1="0" y1="33" x2={colMetaW} y2="33" stroke={colorLine} strokeWidth={strokeThin} /> {/* Horz 1 */}
                <line x1="0" y1="66" x2={colMetaW} y2="66" stroke={colorLine} strokeWidth={strokeThin} /> {/* Horz 2 */}

                {/* --- Row 1 --- */}
                {/* Cell: Date */}
                <g transform={`translate(0, 0)`}>
                    <text x="5" y="8" fontSize="5" fontWeight="bold" fill={colorTextMuted}>DATE</text>
                    <text x={colMetaW / 4} y="20" textAnchor="middle" fontSize="9" fontWeight="bold" fill={colorTextPrimary}>{date}</text>
                </g>
                {/* Cell: Job No */}
                <g transform={`translate(${colMetaW / 2}, 0)`}>
                    <text x="5" y="8" fontSize="5" fontWeight="bold" fill={colorTextMuted}>JOB NO.</text>
                    <text x={colMetaW / 4} y="20" textAnchor="middle" fontSize="9" fontWeight="bold" fill={colorTextPrimary}>{jobNumber}</text>
                </g>

                {/* --- Row 2 --- */}
                {/* Cell: Scale */}
                <g transform={`translate(0, 33)`}>
                    <text x="5" y="8" fontSize="5" fontWeight="bold" fill={colorTextMuted}>SCALE</text>
                    <text x={colMetaW / 4} y="20" textAnchor="middle" fontSize="8" fontWeight="bold" fill={colorTextPrimary}>{scale}</text>
                </g>
                {/* Cell: Drawn/Checked */}
                <g transform={`translate(${colMetaW / 2}, 33)`}>
                    <text x="5" y="8" fontSize="5" fontWeight="bold" fill={colorTextMuted}>DRWN / CHKD</text>
                    <text x={colMetaW / 4} y="20" textAnchor="middle" fontSize="8" fontWeight="bold" fill={colorTextPrimary}>{drawnBy} / {checkedBy}</text>
                </g>

                {/* --- Row 3 (Sheet No) --- */}
                <g transform={`translate(0, 66)`}>
                    <text x="5" y="8" fontSize="5" fontWeight="bold" fill={colorTextMuted}>SHEET NO.</text>
                    {/* Large Sheet Number */}
                    <text x={colMetaW / 2} y="24" textAnchor="middle" fontSize="24" fontWeight="bold" fill={colorTextPrimary} letterSpacing="0.5">{sheetNumber}</text>

                    {/* "OF X" Detail */}
                    <text x={colMetaW - 8} y="28" textAnchor="end" fontSize="7" fontWeight="bold" fill={colorTextMuted}>OF 2</text>
                </g>
            </g>

        </g>
    );
};

export default TitleBlock;

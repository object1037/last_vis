export interface Session {
    username: string;
    terminal: string;
    source: string;
    startDate: Date;
    endDate: Date;
    duration: string;
    stillLoggedIn: boolean;
}

interface ParsedLine {
    line: string;
    username: string;
    terminal: string;
    source: string;
    month: string;
    day: number;
    startHour: number;
    startMin: number;
    year: number;
    startDate: Date;
}

const months: Record<string, number> = {
    Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
    Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11
};

function formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
}

export function parseLastOutput(text: string): Session[] {
    const lines = text.trim().split('\n');
    const sessions: Session[] = [];
    const now = new Date();

    const parsedLines: ParsedLine[] = [];
    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('wtmp') || trimmed.startsWith('btmp')) {
            continue;
        }

        if (trimmed.startsWith('reboot') || trimmed.startsWith('shutdown')) {
            continue;
        }

        const parts = trimmed.split(/\s+/);
        if (parts.length < 6) continue;

        const username = parts[0];
        const terminal = parts[1];
        const source = parts[2];

        let dayIndex = -1;
        for (let i = 3; i < parts.length; i++) {
            if (months[parts[i]] !== undefined) {
                dayIndex = i - 1;
                break;
            }
        }

        if (dayIndex === -1) continue;

        const month = parts[dayIndex + 1];
        const day = parseInt(parts[dayIndex + 2]);
        const startTime = parts[dayIndex + 3];
        const [startHour, startMin] = startTime.split(':').map(Number);

        let year = now.getFullYear();
        let startDate = new Date(year, months[month], day, startHour, startMin);
        if (startDate > now) {
            year--;
            startDate = new Date(year, months[month], day, startHour, startMin);
        }

        parsedLines.push({
            line: trimmed,
            username,
            terminal,
            source,
            month,
            day,
            startHour,
            startMin,
            year,
            startDate
        });
    }

    parsedLines.sort((a, b) => a.startDate.getTime() - b.startDate.getTime());

    for (let i = 0; i < parsedLines.length; i++) {
        const p = parsedLines[i];
        let year = p.year;
        let startDate = p.startDate;

        if (i > 0 && startDate.getTime() < parsedLines[i - 1].startDate.getTime()) {
            year++;
            startDate = new Date(year, months[p.month], p.day, p.startHour, p.startMin);
        }

        const stillLoggedIn = p.line.includes('still logged in');
        let endDate: Date;
        let duration: string;

        if (stillLoggedIn) {
            endDate = now;
            duration = formatDuration((endDate.getTime() - startDate.getTime()) / 1000);
        } else {
            const durationMatch = p.line.match(/\((?:(\d+)\+)?(\d{1,2}):(\d{2})\)\s*$/);
            if (durationMatch) {
                const days = durationMatch[1] ? Number.parseInt(durationMatch[1], 10) : 0;
                const hours = Number.parseInt(durationMatch[2], 10);
                const minutes = Number.parseInt(durationMatch[3], 10);
                const totalSeconds = (days * 86400) + (hours * 3600) + (minutes * 60);
                endDate = new Date(startDate.getTime() + (totalSeconds * 1000));
                duration = days > 0
                    ? `${days}+${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`
                    : `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
            } else {
                const timeStr = p.startHour + ':' + p.startMin.toString().padStart(2, '0');
                const dashIndex = p.line.indexOf('-', p.line.indexOf(timeStr));
                if (dashIndex === -1) continue;

                const afterDash = p.line.substring(dashIndex + 1).trim();
                const partsAfterDash = afterDash.split(/\s+/);
                if (partsAfterDash.length < 1) continue;

                const endTime = partsAfterDash[0];
                const [endHour, endMin] = endTime.split(':').map(Number);

                endDate = new Date(year, months[p.month], p.day, endHour, endMin);
                if (endDate.getTime() < startDate.getTime()) {
                    endDate.setDate(endDate.getDate() + 1);
                }

                duration = 'unknown';
            }
        }

        sessions.push({
            username: p.username,
            terminal: p.terminal,
            source: p.source,
            startDate,
            endDate,
            duration,
            stillLoggedIn
        });
    }

    return sessions;
}

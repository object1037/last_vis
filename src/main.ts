import './style.css'
import { parseLastOutput, type Session } from './parser';

interface Stats {
    totalSessions: number;
    uniqueUsers: number;
    mostActiveUser: string;
    mostActiveDuration: string;
    hasActiveSession: boolean;
}

const sampleData = `alice     pts/0        192.168.1.100    Thu Feb 19 08:30 - 09:45  (01:15)
alice     pts/0        192.168.1.100    Thu Feb 19 13:00 - 17:30  (04:30)
bob       pts/1        192.168.1.101    Thu Feb 19 09:00 - 12:00  (03:00)
bob       pts/2        192.168.1.101    Thu Feb 19 14:00 - 16:00  (02:00)
charlie   pts/3        10.0.0.50        Thu Feb 19 10:00 - 10:30  (00:30)
charlie   pts/3        10.0.0.50        Thu Feb 19 11:00 - 15:00  (04:00)
diana     pts/4        192.168.1.102    Thu Feb 19 07:00 - 18:00  (11:00)
alice     pts/5        192.168.1.100    Thu Feb 19 19:00   still logged in
reboot    system boot  5.15.0-91-generi Thu Feb 19 06:58 - 07:00  (00:02)`;

function formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
}

function generateColors(count: number): string[] {
    const colors = [
        '#4CAF50', '#2196F3', '#FF9800', '#9C27B0', '#F44336',
        '#00BCD4', '#FFEB3B', '#795548', '#607D8B', '#E91E63',
        '#3F51B5', '#009688', '#FF5722', '#8BC34A', '#FFC107'
    ];
    
    const result: string[] = [];
    for (let i = 0; i < count; i++) {
        result.push(colors[i % colors.length]);
    }
    return result;
}

function calculateStats(sessions: Session[]): Stats {
    const usernames = [...new Set(sessions.map(s => s.username))];
    
    const userDurations: Record<string, number> = {};
    usernames.forEach(u => { userDurations[u] = 0; });
    
    let hasActiveSession = false;
    sessions.forEach(s => {
        if (!s.stillLoggedIn) {
            const duration = (s.endDate.getTime() - s.startDate.getTime()) / 1000;
            userDurations[s.username] += duration;
        } else {
            hasActiveSession = true;
        }
    });
    
    let mostActiveUser = usernames[0];
    let maxDuration = userDurations[mostActiveUser];
    
    usernames.forEach(u => {
        if (userDurations[u] > maxDuration) {
            maxDuration = userDurations[u];
            mostActiveUser = u;
        }
    });
    
    return {
        totalSessions: sessions.length,
        uniqueUsers: usernames.length,
        mostActiveUser: mostActiveUser,
        mostActiveDuration: formatDuration(maxDuration),
        hasActiveSession: hasActiveSession
    };
}

function displayStats(stats: Stats): void {
    const statsDiv = document.getElementById('stats');
    if (!statsDiv) return;
    
    const activeNote = stats.hasActiveSession ? '<span style="color: #4CAF50; font-size: 11px;"> (active sessions excluded)</span>' : '';
    statsDiv.innerHTML = `
        <div class="stat-card">
            <div class="stat-label">Total Sessions</div>
            <div class="stat-value">${stats.totalSessions}</div>
        </div>
        <div class="stat-card">
            <div class="stat-label">Unique Users</div>
            <div class="stat-value">${stats.uniqueUsers}</div>
        </div>
        <div class="stat-card">
            <div class="stat-label">Most Active User</div>
            <div class="stat-value">${stats.mostActiveUser}</div>
            <div style="font-size: 12px; color: #666; margin-top: 5px;">${stats.mostActiveDuration}${activeNote}</div>
        </div>
    `;
}

function visualize(): void {
    const errorMessage = document.getElementById('errorMessage');
    if (errorMessage) {
        errorMessage.style.display = 'none';
    }
    
    const text = (document.getElementById('lastOutput') as HTMLTextAreaElement)?.value || '';
    if (!text.trim()) {
        if (errorMessage) {
            errorMessage.textContent = 'Please paste some last command output first.';
            errorMessage.style.display = 'block';
        }
        return;
    }
    
    const sessions = parseLastOutput(text);
    
    if (sessions.length === 0) {
        if (errorMessage) {
            errorMessage.textContent = 'Could not parse any valid sessions from the input. Please check the format.';
            errorMessage.style.display = 'block';
        }
        return;
    }
    
    // Get unique usernames sorted alphabetically
    const usernames = [...new Set(sessions.map(s => s.username))].sort();
    const colors = generateColors(usernames.length);
    const usernameColors: Record<string, string> = {};
    usernames.forEach((u, i) => { usernameColors[u] = colors[i]; });
    
    // Calculate stats
    const stats = calculateStats(sessions);
    displayStats(stats);
    
    // Group sessions by user
    const userSessions: Record<string, Session[]> = {};
    usernames.forEach(u => { userSessions[u] = []; });
    sessions.forEach(s => { userSessions[s.username].push(s); });
    
    // Calculate time range
    const allStartTimes = sessions.map(s => s.startDate.getTime());
    const allEndTimes = sessions.map(s => s.endDate.getTime());
    const minTime = Math.min(...allStartTimes);
    const maxTime = Math.max(...allEndTimes);
    const timeRange = maxTime - minTime;
    const padding = timeRange * 0.05;
    const timelineStart = minTime - padding;
    const timelineEnd = maxTime + padding;
    const timelineRange = timelineEnd - timelineStart;
    
    // Create timeline HTML
    const timeline = document.getElementById('timeline');
    if (!timeline) return;
    timeline.innerHTML = '';
    
    // Create header with time scale
    const header = document.createElement('div');
    header.className = 'timeline-header';
    
    const labelDiv = document.createElement('div');
    labelDiv.className = 'timeline-label';
    labelDiv.textContent = 'Username';
    header.appendChild(labelDiv);
    
    const scaleDiv = document.createElement('div');
    scaleDiv.className = 'timeline-scale';
    
    // Determine time format based on range
    const ONE_DAY = 24 * 60 * 60 * 1000; // 24 hours in milliseconds
    const showDate = timelineRange > ONE_DAY;
    
    // Create 6 time markers
    const markerCount = 6;
    for (let i = 0; i <= markerCount; i++) {
        const markerTime = timelineStart + (timelineRange * i / markerCount);
        const marker = document.createElement('div');
        marker.className = 'timeline-scale-mark';
        const date = new Date(markerTime);
        
        if (showDate) {
            // Show month/day for long ranges
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            const month = months[date.getMonth()];
            const day = date.getDate();
            const hours = date.getHours().toString().padStart(2, '0');
            const minutes = date.getMinutes().toString().padStart(2, '0');
            marker.textContent = `${month} ${day} ${hours}:${minutes}`;
        } else {
            // Show only time for short ranges
            const hours = date.getHours().toString().padStart(2, '0');
            const minutes = date.getMinutes().toString().padStart(2, '0');
            marker.textContent = `${hours}:${minutes}`;
        }
        
        scaleDiv.appendChild(marker);
    }
    header.appendChild(scaleDiv);
    timeline.appendChild(header);
    
    // Create rows for each user
    usernames.forEach(username => {
        const row = document.createElement('div');
        row.className = 'timeline-row';
        
        const usernameDiv = document.createElement('div');
        usernameDiv.className = 'timeline-username';
        usernameDiv.textContent = username;
        row.appendChild(usernameDiv);
        
        const track = document.createElement('div');
        track.className = 'timeline-track';
        
        userSessions[username].forEach(session => {
            const bar = document.createElement('div');
            bar.className = 'timeline-bar';
            bar.style.backgroundColor = usernameColors[username];
            
            const startPercent = ((session.startDate.getTime() - timelineStart) / timelineRange) * 100;
            const duration = session.endDate.getTime() - session.startDate.getTime();
            const widthPercent = (duration / timelineRange) * 100;
            
            bar.style.left = `${startPercent}%`;
            bar.style.width = `${Math.max(widthPercent, 0.5)}%`;
            bar.textContent = session.terminal;
            
            // Tooltip events
            bar.addEventListener('mouseenter', () => {
                const tooltip = document.getElementById('tooltip');
                if (!tooltip) return;
                const rect = bar.getBoundingClientRect();
                const anchor = document.getElementById('chartSection') ?? timeline;
                const anchorRect = anchor.getBoundingClientRect();
                
                tooltip.innerHTML = `
                    <strong>${session.username} - ${session.terminal}</strong><br>
                    Source: ${session.source}<br>
                    Start: ${session.startDate.toLocaleString()}<br>
                    End: ${session.stillLoggedIn ? 'Still logged in' : session.endDate.toLocaleString()}<br>
                    Duration: ${session.duration}
                `;
                
                tooltip.style.left = `${rect.left - anchorRect.left}px`;
                tooltip.style.top = `${rect.top - anchorRect.top}px`;
                tooltip.style.transform = 'translateY(calc(-100% - 6px))';
                tooltip.classList.add('visible');
            });
            
            bar.addEventListener('mouseleave', () => {
                const tooltip = document.getElementById('tooltip');
                if (tooltip) {
                    tooltip.style.transform = '';
                    tooltip.classList.remove('visible');
                }
            });
            
            track.appendChild(bar);
        });
        
        row.appendChild(track);
        timeline.appendChild(row);
    });
    
    // Create legend
    const legend = document.getElementById('legend');
    if (!legend) return;
    legend.innerHTML = '';
    usernames.forEach(username => {
        const item = document.createElement('div');
        item.className = 'legend-item';
        
        const color = document.createElement('div');
        color.className = 'legend-color';
        color.style.backgroundColor = usernameColors[username];
        
        const label = document.createElement('span');
        label.textContent = username;
        
        item.appendChild(color);
        item.appendChild(label);
        legend.appendChild(item);
    });
    
    // Show chart section
    const chartSection = document.getElementById('chartSection');
    if (chartSection) {
        chartSection.style.display = 'block';
    }
}

function loadSample(): void {
    const textarea = document.getElementById('lastOutput') as HTMLTextAreaElement;
    if (textarea) {
        textarea.value = sampleData;
    }
    visualize();
}

function clearAll(): void {
    const textarea = document.getElementById('lastOutput') as HTMLTextAreaElement;
    if (textarea) {
        textarea.value = '';
    }
    const chartSection = document.getElementById('chartSection');
    if (chartSection) {
        chartSection.style.display = 'none';
    }
    const errorMessage = document.getElementById('errorMessage');
    if (errorMessage) {
        errorMessage.style.display = 'none';
    }
}

// Event listeners
document.addEventListener('DOMContentLoaded', () => {
    const visualizeBtn = document.getElementById('visualizeBtn');
    const loadSampleBtn = document.getElementById('loadSampleBtn');
    const clearBtn = document.getElementById('clearBtn');
    
    if (visualizeBtn) {
        visualizeBtn.addEventListener('click', visualize);
    }
    if (loadSampleBtn) {
        loadSampleBtn.addEventListener('click', loadSample);
    }
    if (clearBtn) {
        clearBtn.addEventListener('click', clearAll);
    }
});

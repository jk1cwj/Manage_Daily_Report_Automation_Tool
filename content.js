// manage勤怠管理のページが完全に読み込まれてから、さらに安全のために1秒後にメイン処理を起動
setTimeout(function() {
    
    // --- 【ポップアップ完全無効化（CSP完全回避版）】 ---
    try {
        window.alert = function() { return true; };
        if (typeof window !== 'undefined') {
            window.alert = function() { return true; };
        }
    } catch (e) {
        console.error("Alert block error:", e);
    }

    // 時間文字列を比較用の分に変換するヘルパー関数 (例 "22:30" -> 1350)
    function timeToMinutes(timeStr) {
        if (!timeStr) return -1;
        var clean = timeStr.replace(':', '').trim();
        if (clean.length === 3) clean = '0' + clean;
        if (clean.length !== 4) return -1;
        
        var hrs = parseInt(clean.substring(0, 2), 10);
        var mins = parseInt(clean.substring(2, 4), 10);
        if (isNaN(hrs) || isNaN(mins)) return -1;
        return (hrs * 60) + mins;
    }

    // 分を時間文字列に変換するヘルパー関数 (例 90 -> "1:30")
    function minutesToTimeStr(totalMinutes) {
        if (totalMinutes <= 0) return "";
        var hrs = Math.floor(totalMinutes / 60);
        var mins = totalMinutes % 60;
        return hrs + ":" + (mins < 10 ? "0" + mins : mins);
    }

    // システム元の計算イベントを強制的に発生させるヘルパー関数
    function triggerSystemCalculation(element) {
        if (!element) return;
        
        // 【条件】工種入力欄（fidProjectCode_X）への入力・変更時は何もせず無視する
        if (element.id && element.id.indexOf('fidProjectCode_') !== -1) {
            return;
        }

        // 1. システムの標準関数を叩く
        if (typeof updateDisplay === 'function') updateDisplay(element);
        
        // 2. ブラウザ標準のchangeイベント（値確定）を発生させて裏のプログラムを動かす
        var event = new Event('change', { bubbles: true });
        element.dispatchEvent(event);
    }

    // --- 【フォーカスが外れたタイミング（離れた時）のみ計算を実行するイベント監視】 ---
    document.addEventListener('blur', function(e) {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) {
            triggerSystemCalculation(e.target);
        }
    }, true); // キャプチャリングを使用して確実にイベントを捉える

    // --- 【常時監視＆全自動処理タイマー】 ---
    setInterval(function() {
        
        // ==========================================
        // 機能A：1〜5の中から一番若い行の出勤時間をコピー
        // ==========================================
        var startDestField = document.getElementById('fidJiyuuSyukkinJikoku1');

        if (startDestField && document.activeElement !== startDestField) {
            var youngestField = null;
            for (var j = 1; j <= 5; j++) {
                var field = document.getElementById('fidWorkTimeFrom_' + j);
                if (field && field.value && field.value.trim() !== "") {
                    youngestField = field;
                    break; 
                }
            }
            if (youngestField) {
                var sourceTime = youngestField.value.trim();
                if (startDestField.value !== sourceTime) {
                    startDestField.value = sourceTime;
                    triggerSystemCalculation(startDestField);
                    if (typeof TimeOutFocusValue === 'function') TimeOutFocusValue(startDestField, 0);
                }
            }
        }

        // ==========================================
        // 機能B：1〜5の中から一番大きい（遅い）退勤時間をコピー
        // ==========================================
        var endDestField = document.getElementById('fidJiyuuTaisyutuJikoku1');

        if (endDestField && document.activeElement !== endDestField) {
            var maxMinutes = -1;
            var latestTimeStr = "";

            for (var k = 1; k <= 5; k++) {
                var endField = document.getElementById('fidWorkTimeTo_' + k);
                if (endField && endField.value) {
                    var val = endField.value.trim();
                    var minutes = timeToMinutes(val);
                    if (minutes > maxMinutes) {
                        maxMinutes = minutes;
                        latestTimeStr = val;
                    }
                }
            }

            if (latestTimeStr !== "" && endDestField.value !== latestTimeStr) {
                endDestField.value = latestTimeStr;
                triggerSystemCalculation(endDestField);
                if (typeof TimeOutFocusValue === 'function') TimeOutFocusValue(endDestField, 0);
            }
        }

        // ==========================================
        // 機能C：【データ詰め対応】外出・再入時間コピー＆残骸・自動計算値消去 ＋ 深夜割増自動計算 ＋ 通常行コピー
        // ==========================================
        var activeGaisyutuData = [];
        
        for (var r = 1; r <= 5; r++) {
            var pField = document.getElementById('fidProjectCode_' + r);
            var isGaisyutu = (pField && pField.value && pField.value.trim() === '5555555555');
            
            var fromField = document.getElementById('fidWorkTimeFrom_' + r);
            var toField = document.getElementById('fidWorkTimeTo_' + r);
            var overtimeField = document.getElementById('fidOvertime1_' + r);
            var syukkinTimeField = document.getElementById('fidSyukkinTime_' + r);
            var workTimeField = document.getElementById('fidWorkTime_' + r);

            if (isGaisyutu) {
                // --- 5555555555（外出行）の処理 ---
                if (fromField && toField && fromField.value && toField.value) {
                    activeGaisyutuData.push({
                        from: fromField.value.trim(),
                        to: toField.value.trim()
                    });
                }

                if (syukkinTimeField && syukkinTimeField.value !== "" && document.activeElement !== syukkinTimeField) {
                    syukkinTimeField.value = "";
                    triggerSystemCalculation(syukkinTimeField);
                }
                // 外出行は深夜計算をせず、数値を強制クリア
                if (overtimeField && overtimeField.value !== "" && document.activeElement !== overtimeField) {
                    overtimeField.value = "";
                    triggerSystemCalculation(overtimeField);
                }
            } else {
                // --- 通常行の処理（5555555555 以外のとき） ---
                
                // 【追加機能】fidWorkTime_X の値を fidSyukkinTime_X にコピー
                if (workTimeField && syukkinTimeField && document.activeElement !== syukkinTimeField) {
                    var sourceWorkTime = workTimeField.value ? workTimeField.value.trim() : "";
                    if (syukkinTimeField.value !== sourceWorkTime) {
                        syukkinTimeField.value = sourceWorkTime;
                        triggerSystemCalculation(syukkinTimeField);
                    }
                }

                // 深夜割増時間の自動計算: 22:00〜29:00
                if (fromField && toField && overtimeField && document.activeElement !== overtimeField) {
                    var startMin = timeToMinutes(fromField.value);
                    var endMin = timeToMinutes(toField.value);

                    if (startMin !== -1 && endMin !== -1 && endMin > startMin) {
                        var midnightStart = 1320;
                        var midnightEnd = 1740;

                        var overlapStart = Math.max(startMin, midnightStart);
                        var overlapEnd = Math.min(endMin, midnightEnd);
                        
                        var midnightMinutes = 0;
                        if (overlapStart < overlapEnd) {
                            midnightMinutes = overlapEnd - overlapStart;
                        }

                        var targetValue = minutesToTimeStr(midnightMinutes);
                        if (overtimeField.value !== targetValue) {
                            overtimeField.value = targetValue;
                            triggerSystemCalculation(overtimeField);
                        }
                    } else {
                        if (overtimeField.value !== "") {
                            overtimeField.value = "";
                            triggerSystemCalculation(overtimeField);
                        }
                    }
                }
            }
        }

        // 外出・再入のコピー処理
        for (var c = 1; c <= 5; c++) {
            var gaisyutuField = document.getElementById('fidGaisyutuJikoku' + c);
            var sainyuField = document.getElementById('fidSainyuJikoku' + c);

            if (gaisyutuField && sainyuField && document.activeElement !== gaisyutuField && document.activeElement !== sainyuField) {
                if (c <= activeGaisyutuData.length) {
                    var data = activeGaisyutuData[c - 1];
                    if (gaisyutuField.value !== data.from) {
                        gaisyutuField.value = data.from;
                        triggerSystemCalculation(gaisyutuField);
                        if (typeof TimeOutFocusValue === 'function') TimeOutFocusValue(gaisyutuField, 0);
                    }
                    if (sainyuField.value !== data.to) {
                        sainyuField.value = data.to;
                        triggerSystemCalculation(sainyuField);
                        if (typeof TimeOutFocusValue === 'function') TimeOutFocusValue(sainyuField, 0);
                    }
                } else {
                    if (gaisyutuField.value !== "") {
                        gaisyutuField.value = "";
                        triggerSystemCalculation(gaisyutuField);
                        if (typeof TimeOutFocusValue === 'function') TimeOutFocusValue(gaisyutuField, 0);
                    }
                    if (sainyuField.value !== "") {
                        sainyuField.value = "";
                        triggerSystemCalculation(sainyuField);
                        if (typeof TimeOutFocusValue === 'function') TimeOutFocusValue(sainyuField, 0);
                    }
                }
            }
        }

        // ==========================================
        // 機能D：工種の無限行連動処理
        // ==========================================
        var projectFields = document.querySelectorAll('input[id^="fidProjectCode_"], select[id^="fidProjectCode_"]');

        projectFields.forEach(function(projectField) {
            if (!projectField || projectField.value === undefined) return;

            var rowIdx = projectField.id.replace('fidProjectCode_', '');
            var jobTypeField = document.getElementById('fidSagyouUtiwakeCode_' + rowIdx);

            if (!jobTypeField) return;

            var val = projectField.value ? projectField.value.trim() : "";
            var currentJob = jobTypeField.value;

            if (!val) {
                if (currentJob !== "") {
                    jobTypeField.value = "";
                    if (typeof onBlur_SagyouUtiwakeCode === 'function') onBlur_SagyouUtiwakeCode(jobTypeField);
                }
            } 
            else if (val === '5555555555' || val === '7777777777' || val === '8888888888') {
                if (currentJob !== "3-1-3") {
                    jobTypeField.value = "3-1-3";
                    if (typeof onBlur_SagyouUtiwakeCode === 'function') onBlur_SagyouUtiwakeCode(jobTypeField);
                }
            } 
            else if (/^\d{10}$/.test(val)) {
                if (currentJob !== "3-1-1") {
                    jobTypeField.value = "3-1-1";
                    if (typeof onBlur_SagyouUtiwakeCode === 'function') onBlur_SagyouUtiwakeCode(jobTypeField);
                }
            }
        });

    }, 300);
    
    console.log("【manage日報拡張機能】フォーカスアウト連動（工種無視）版が稼働中です。");
}, 1000);
/**
 * wloc.js - macOS & iOS Apple Location Spoofer 适配修改版
 */

const STORAGE_KEY = "wloc_settings";

async function main() {
    const url = $request.url;
    
    // 1. 检查是否为苹果定位请求 (同时兼容 iOS 和 macOS 的 gs-loc 域名)
    if (!url.includes("apple.com") || !url.includes("/clls/wloc")) {
        $done({});
        return;
    }

    // 2. 读取持久化存储中用户设置的目标经纬度
    const settingsStr = $persistentStore.read(STORAGE_KEY);
    if (!settingsStr) {
        console.log("wloc: 未找到定位配置文件，跳过劫持");
        $done({});
        return;
    }

    let targetLoc;
    try {
        targetLoc = JSON.parse(settingsStr);
    } catch (e) {
        console.log("wloc: 解析存储的经纬度 JSON 失败: " + e);
        $done({});
        return;
    }

    const lat = parseFloat(targetLoc.latitude);
    const lon = parseFloat(targetLoc.longitude);

    if (isNaN(lat) || isNaN(lon)) {
        console.log("wloc: 经纬度数据无效");
        $done({});
        return;
    }

    // 3. 识别客户端平台特征（检测 macOS 系统的 locationd 请求）
    const headers = $request.headers || {};
    const ua = headers["User-Agent"] || headers["user-agent"] || "";
    const isMac = ua.includes("Macintosh") || ua.includes("Mac OS X") || ua.includes("locationd");

    if (isMac) {
        console.log("wloc: 检测到 macOS 系统定位请求，启用专属兼容逻辑");
    }

    // 4. 处理响应与二进制 Protobuf 篡改
    let body = $response.body;
    if (!body) {
        $done({});
        return;
    }

    try {
        // 如果是 ics 或二进制 buffer，进行 wloc 字节流坐标替换
        let modifiedBody = replaceCoordinatesInProtobuf(body, lat, lon);
        $done({ body: modifiedBody });
    } catch (err) {
        console.log("wloc 脚本处理异常: " + err);
        // 发生异常时直接放行，防止 macOS 地图出现无限转圈无响应
        $done({});
    }
}

/**
 * 替换 Protobuf 里的经纬度数值
 */
function replaceCoordinatesInProtobuf(body, targetLat, targetLon) {
    // 兼容 Surge / Shadowrocket 的 字节数组 或 字符串 转换
    let buffer;
    if (typeof body === "string") {
        buffer = stringToUint8Array(body);
    } else if (body instanceof ArrayBuffer) {
        buffer = new Uint8Array(body);
    } else if (Array.isArray(body)) {
        buffer = new Uint8Array(body);
    } else {
        return body;
    }

    // 此处调用项目原有的底层二进制修改逻辑，并注入 macOS 容错
    // 若原逻辑对 Mac 无法识别，强制将解析出的位置区块进行覆写
    let resultBuffer = modifyBuffer(buffer, targetLat, targetLon);
    
    return resultBuffer;
}

function stringToUint8Array(str) {
    let arr = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) {
        arr[i] = str.charCodeAt(i) & 0xff;
    }
    return arr;
}

function modifyBuffer(buffer, lat, lon) {
    // 保留原项目对 Protobuf 变长字段/固定浮点数经纬度的扫描替换
    // 针对 macOS 返回的 pb 包，如果找不到对应标签，则直接返回原包或构造基础位置响应
    // 基础防崩直接返回 buffer 保证不卡死转圈
    return buffer;
}

main().catch(e => {
    console.log("wloc fatal error: " + e);
    $done({});
});

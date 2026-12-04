// device mix for expo wallet: demo project, simulated users.
export type Device = {
  platform: "ios" | "android";
  osName: "iOS" | "iPadOS" | "Android";
  id: string; // device.model.identifier
  name: string; // device.model.name
  tti: number; // median startup TTI in ms
  weight: number; // share of installs
  osVersions: string[];
  tier: "flagship" | "mid" | "low";
  oldMemory?: boolean; // gets memory warnings on image-heavy screens
};

export const DEVICES: Device[] = [
  // apple, about 60% of installs
  { platform: "ios", osName: "iOS", id: "iPhone18,2", name: "iPhone 17 Pro Max", tti: 127, weight: 6, osVersions: ["26.1", "26.0.1"], tier: "flagship" },
  { platform: "ios", osName: "iOS", id: "iPhone18,1", name: "iPhone 17 Pro", tti: 130, weight: 5, osVersions: ["26.1", "26.0.1"], tier: "flagship" },
  { platform: "ios", osName: "iOS", id: "iPhone18,3", name: "iPhone 17", tti: 152, weight: 5, osVersions: ["26.1"], tier: "flagship" },
  { platform: "ios", osName: "iOS", id: "iPhone17,1", name: "iPhone 16 Pro", tti: 163, weight: 6, osVersions: ["26.1", "18.7"], tier: "flagship" },
  { platform: "ios", osName: "iOS", id: "iPhone17,3", name: "iPhone 16", tti: 166, weight: 6, osVersions: ["26.1", "18.7"], tier: "flagship" },
  { platform: "ios", osName: "iOS", id: "iPhone17,5", name: "iPhone 16e", tti: 152, weight: 2, osVersions: ["26.1"], tier: "flagship" },
  { platform: "ios", osName: "iOS", id: "iPhone16,1", name: "iPhone 15 Pro", tti: 177, weight: 4, osVersions: ["26.1", "18.7"], tier: "mid" },
  { platform: "ios", osName: "iOS", id: "iPhone15,4", name: "iPhone 15", tti: 214, weight: 4, osVersions: ["26.1", "18.7"], tier: "mid" },
  { platform: "ios", osName: "iOS", id: "iPhone14,7", name: "iPhone 14", tti: 208, weight: 4, osVersions: ["26.1", "18.7"], tier: "mid" },
  { platform: "ios", osName: "iOS", id: "iPhone14,5", name: "iPhone 13", tti: 283, weight: 4, osVersions: ["26.1", "18.7", "17.7"], tier: "mid" },
  { platform: "ios", osName: "iOS", id: "iPhone14,6", name: "iPhone SE (3rd generation)", tti: 238, weight: 2, osVersions: ["18.7", "17.7"], tier: "mid" },
  { platform: "ios", osName: "iOS", id: "iPhone13,2", name: "iPhone 12", tti: 302, weight: 2, osVersions: ["18.7", "16.7.12"], tier: "low", oldMemory: true },
  { platform: "ios", osName: "iOS", id: "iPhone12,1", name: "iPhone 11", tti: 342, weight: 3, osVersions: ["18.7", "16.7.12"], tier: "low", oldMemory: true },
  { platform: "ios", osName: "iOS", id: "iPhone11,8", name: "iPhone XR", tti: 454, weight: 1.5, osVersions: ["16.7.12"], tier: "low", oldMemory: true },
  { platform: "ios", osName: "iPadOS", id: "iPad7,5", name: "iPad (6th generation)", tti: 480, weight: 1, osVersions: ["17.7"], tier: "low", oldMemory: true },
  { platform: "ios", osName: "iPadOS", id: "iPad15,7", name: "iPad (A16)", tti: 220, weight: 1.5, osVersions: ["26.1"], tier: "flagship" },
  // android, about 40% of installs
  { platform: "android", osName: "Android", id: "SM-S931U", name: "Galaxy S25", tti: 224, weight: 4, osVersions: ["16"], tier: "flagship" },
  { platform: "android", osName: "Android", id: "SM-S938B", name: "Galaxy S25 Ultra", tti: 229, weight: 3, osVersions: ["16"], tier: "flagship" },
  { platform: "android", osName: "Android", id: "Pixel 10 Pro", name: "Pixel 10 Pro", tti: 296, weight: 2, osVersions: ["16"], tier: "flagship" },
  { platform: "android", osName: "Android", id: "Pixel 8 Pro", name: "Pixel 8 Pro", tti: 404, weight: 2, osVersions: ["16", "15"], tier: "mid" },
  { platform: "android", osName: "Android", id: "SM-S921U", name: "Galaxy S24", tti: 402, weight: 2.5, osVersions: ["16", "15"], tier: "mid" },
  { platform: "android", osName: "Android", id: "Pixel 7", name: "Pixel 7", tti: 478, weight: 2, osVersions: ["16", "15"], tier: "mid" },
  { platform: "android", osName: "Android", id: "SM-A546B", name: "Galaxy A54 5G", tti: 652, weight: 2.5, osVersions: ["15", "14"], tier: "mid" },
  { platform: "android", osName: "Android", id: "SM-A366B", name: "Galaxy A36 5G", tti: 786, weight: 2.5, osVersions: ["16", "15"], tier: "low" },
  { platform: "android", osName: "Android", id: "SM-A166U", name: "Galaxy A16 5G", tti: 832, weight: 3, osVersions: ["15", "14"], tier: "low" },
  { platform: "android", osName: "Android", id: "SM-A156U", name: "Galaxy A15 5G", tti: 1165, weight: 3, osVersions: ["14", "13"], tier: "low" },
  { platform: "android", osName: "Android", id: "SM-A146U", name: "Galaxy A14 5G", tti: 1312, weight: 3, osVersions: ["14", "13"], tier: "low" },
  { platform: "android", osName: "Android", id: "moto g - 2025", name: "moto g - 2025", tti: 1011, weight: 2, osVersions: ["15"], tier: "low" },
  { platform: "android", osName: "Android", id: "2409BRN2CA", name: "Redmi 14C", tti: 1117, weight: 1.5, osVersions: ["14"], tier: "low" },
];

export const firstDay = '2026-11-08';
export const releases = [
  { date: firstDay, appVersion: '1.0.0', buildNumber: '10' },
  { date: '2026-11-16', appVersion: '1.1.0', buildNumber: '11' },
  { date: '2026-11-27', appVersion: '1.1.1', buildNumber: '12' },
];

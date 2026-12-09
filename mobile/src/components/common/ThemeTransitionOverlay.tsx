import React, { ComponentRef, RefObject, useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
  LayoutChangeEvent,
  NativeModules,
  Platform,
  StyleSheet,
  TurboModuleRegistry,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import { useThemeStore } from '../../store/themeStore';

const REVEAL_DURATION_MS = 480;
const FALLBACK_WAVE_DURATION_MS = 420;
const INITIAL_REVEAL_RADIUS = 10;
const REVEAL_EASING = Easing.bezier(0.2, 0.9, 0.25, 1);

interface ThemeTransitionOverlayProps {
  captureTargetRef: RefObject<ComponentRef<typeof View> | null>;
}

interface RevealStage {
  id: number;
  mode: 'snapshot' | 'wave';
  oldUri: string | null;
  newUri: string | null;
  cx: number;
  cy: number;
  width: number;
  height: number;
  maxRadius: number;
  targetIsDark: boolean;
}

const waitFrames = (count = 1): Promise<void> =>
  new Promise((resolve) => {
    const step = (remaining: number) => {
      if (remaining <= 0) {
        resolve();
        return;
      }
      requestAnimationFrame(() => step(remaining - 1));
    };
    step(count);
  });

const raceTimeout = (promise: Promise<void>, ms: number): Promise<void> =>
  Promise.race([
    promise,
    new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    }),
  ]);

const isViewShotAvailable = (): boolean => {
  if (Platform.OS === 'web') return false;
  try {
    const mod = TurboModuleRegistry.get('RNViewShot') ?? NativeModules.RNViewShot;
    return Boolean(mod && typeof (mod as { captureRef?: unknown }).captureRef === 'function');
  } catch {
    return false;
  }
};

const releaseSnapshotSafely = (uri: string | null | undefined) => {
  if (!uri) return;
  try {
    releaseCapture(uri);
  } catch {
    // Ignore cleanup failures if native module is unavailable or file already removed.
  }
};

/**
 * Nothing-Phone style circular screen reveal overlay.
 * Captures the outgoing UI, switches the entire app theme underneath, captures the
 * incoming UI, then expands a hardware-clipped circular boundary from the exact tap
 * coordinates so the entire app peels into the new theme in real time.
 */
export const ThemeTransitionOverlay: React.FC<ThemeTransitionOverlayProps> = ({
  captureTargetRef,
}) => {
  const { width: winW, height: winH } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const transitionRequest = useThemeStore((s) => s.transitionRequest);
  const setThemeMode = useThemeStore((s) => s.setThemeMode);
  const clearTransitionRequest = useThemeStore((s) => s.clearTransitionRequest);

  const [revealStage, setRevealStage] = useState<RevealStage | null>(null);

  const overlayRootRef = useRef<ComponentRef<typeof View> | null>(null);
  const activeIdRef = useRef<number | null>(null);
  const layoutSizeRef = useRef<{ width: number; height: number }>({
    width: winW,
    height: winH,
  });
  const capturedUrisRef = useRef<{ oldUri: string | null; newUri: string | null }>({
    oldUri: null,
    newUri: null,
  });
  const oldLoadResolverRef = useRef<(() => void) | null>(null);
  const newLoadResolverRef = useRef<(() => void) | null>(null);

  const originX = useSharedValue(winW - 42);
  const originY = useSharedValue(56);
  const revealRadius = useSharedValue(INITIAL_REVEAL_RADIUS);
  const maxRadiusShared = useSharedValue(1000);
  const clipOpacity = useSharedValue(0);
  const waveOpacity = useSharedValue(0);
  const targetDark = useSharedValue(1);

  const releaseAllCapturedUris = useCallback(() => {
    const { oldUri, newUri } = capturedUrisRef.current;
    capturedUrisRef.current = { oldUri: null, newUri: null };
    releaseSnapshotSafely(oldUri);
    releaseSnapshotSafely(newUri);
  }, []);

  const finishTransition = useCallback(
    (id: number) => {
      if (activeIdRef.current !== id) return;
      // Drop oldUri first while clipOpacity remains 1 so newUri still covers 100% of screen,
      // preventing any 1-frame flash of the outgoing theme before overlay unmount.
      waveOpacity.set(0);
      setRevealStage((prev) =>
        prev && prev.id === id ? { ...prev, oldUri: null } : prev
      );

      requestAnimationFrame(() => {
        if (activeIdRef.current !== id) return;
        activeIdRef.current = null;
        const { oldUri, newUri } = capturedUrisRef.current;
        capturedUrisRef.current = { oldUri: null, newUri: null };
        setRevealStage(null);
        clearTransitionRequest(id);
        setTimeout(() => {
          releaseSnapshotSafely(oldUri);
          releaseSnapshotSafely(newUri);
        }, 180);
      });
    },
    [clearTransitionRequest, waveOpacity]
  );

  useEffect(() => {
    return () => {
      cancelAnimation(revealRadius);
      cancelAnimation(clipOpacity);
      cancelAnimation(waveOpacity);
      releaseAllCapturedUris();
    };
  }, [revealRadius, clipOpacity, waveOpacity, releaseAllCapturedUris]);

  useEffect(() => {
    if (!transitionRequest) return;
    const { id, targetMode, targetIsDark, origin } = transitionRequest;
    activeIdRef.current = id;

    if (reducedMotion) {
      cancelAnimation(revealRadius);
      clipOpacity.set(0);
      waveOpacity.set(0);
      releaseAllCapturedUris();
      void setThemeMode(targetMode);
      clearTransitionRequest(id);
      return;
    }

    const measureContainer = (): Promise<{
      winX: number;
      winY: number;
      w: number;
      h: number;
    }> =>
      new Promise((resolve) => {
        const node = overlayRootRef.current;
        const fallbackW = layoutSizeRef.current.width > 0 ? layoutSizeRef.current.width : winW;
        const fallbackH = layoutSizeRef.current.height > 0 ? layoutSizeRef.current.height : winH;

        if (node && typeof node.measureInWindow === 'function') {
          node.measureInWindow((wx, wy, ww, wh) => {
            resolve({
              winX: Number.isFinite(wx) ? wx : 0,
              winY: Number.isFinite(wy) ? wy : 0,
              w: ww > 0 ? ww : fallbackW,
              h: wh > 0 ? wh : fallbackH,
            });
          });
        } else {
          resolve({ winX: 0, winY: 0, w: fallbackW, h: fallbackH });
        }
      });

    const runWaveFallback = (cx: number, cy: number, w: number, h: number, maxR: number) => {
      if (activeIdRef.current !== id) return;
      void setThemeMode(targetMode);

      cancelAnimation(revealRadius);
      originX.set(cx);
      originY.set(cy);
      maxRadiusShared.set(maxR);
      targetDark.set(targetIsDark ? 1 : 0);
      clipOpacity.set(0);
      waveOpacity.set(1);
      revealRadius.set(INITIAL_REVEAL_RADIUS);

      setRevealStage({
        id,
        mode: 'wave',
        oldUri: null,
        newUri: null,
        cx,
        cy,
        width: w,
        height: h,
        maxRadius: maxR,
        targetIsDark,
      });

      revealRadius.set(
        withTiming(
          maxR,
          { duration: FALLBACK_WAVE_DURATION_MS, easing: REVEAL_EASING },
          (finished) => {
            if (finished) {
              scheduleOnRN(finishTransition, id);
            }
          }
        )
      );
    };

    const runTransition = async () => {
      const { winX, winY, w, h } = await measureContainer();
      if (activeIdRef.current !== id) return;

      const rawX = origin?.x ?? w - 42;
      const rawY = origin?.y ?? 56;
      const cx = Math.min(Math.max(rawX - winX, 0), w);
      const cy = Math.min(Math.max(rawY - winY, 0), h);

      const maxR =
        Math.max(
          Math.hypot(cx, cy),
          Math.hypot(w - cx, cy),
          Math.hypot(cx, h - cy),
          Math.hypot(w - cx, h - cy),
          240
        ) + 28;

      const targetNode = captureTargetRef.current;
      if (!isViewShotAvailable() || !targetNode) {
        runWaveFallback(cx, cy, w, h, maxR);
        return;
      }

      try {
        releaseAllCapturedUris();
        cancelAnimation(revealRadius);
        clipOpacity.set(0);
        waveOpacity.set(0);

        const oldUri = await captureRef(targetNode, {
          format: 'jpg',
          quality: 0.94,
          result: 'tmpfile',
        });

        if (activeIdRef.current !== id) {
          releaseSnapshotSafely(oldUri);
          return;
        }

        capturedUrisRef.current.oldUri = oldUri;

        originX.set(cx);
        originY.set(cy);
        maxRadiusShared.set(maxR);
        targetDark.set(targetIsDark ? 1 : 0);
        revealRadius.set(INITIAL_REVEAL_RADIUS);

        const oldLoadedPromise = new Promise<void>((resolve) => {
          oldLoadResolverRef.current = resolve;
        });

        setRevealStage({
          id,
          mode: 'snapshot',
          oldUri,
          newUri: null,
          cx,
          cy,
          width: w,
          height: h,
          maxRadius: maxR,
          targetIsDark,
        });

        await raceTimeout(oldLoadedPromise, 400);
        await waitFrames(1);
        if (activeIdRef.current !== id) return;

        void setThemeMode(targetMode);
        await waitFrames(4);
        await new Promise((resolve) => setTimeout(resolve, 24));
        if (activeIdRef.current !== id) return;

        const currentTarget = captureTargetRef.current;
        if (!currentTarget) {
          finishTransition(id);
          return;
        }

        const newUri = await captureRef(currentTarget, {
          format: 'jpg',
          quality: 0.94,
          result: 'tmpfile',
        });

        if (activeIdRef.current !== id) {
          releaseSnapshotSafely(newUri);
          return;
        }

        capturedUrisRef.current.newUri = newUri;

        const newLoadedPromise = new Promise<void>((resolve) => {
          newLoadResolverRef.current = resolve;
        });

        setRevealStage((prev) =>
          prev && prev.id === id ? { ...prev, newUri } : prev
        );

        await raceTimeout(newLoadedPromise, 400);
        await waitFrames(1);
        if (activeIdRef.current !== id) return;

        clipOpacity.set(1);
        waveOpacity.set(1);

        revealRadius.set(
          withTiming(
            maxR,
            { duration: REVEAL_DURATION_MS, easing: REVEAL_EASING },
            (finished) => {
              if (finished) {
                scheduleOnRN(finishTransition, id);
              }
            }
          )
        );
      } catch {
        releaseAllCapturedUris();
        runWaveFallback(cx, cy, w, h, maxR);
      }
    };

    void runTransition();
  }, [
    transitionRequest,
    reducedMotion,
    winW,
    winH,
    captureTargetRef,
    originX,
    originY,
    revealRadius,
    maxRadiusShared,
    clipOpacity,
    waveOpacity,
    targetDark,
    setThemeMode,
    clearTransitionRequest,
    finishTransition,
    releaseAllCapturedUris,
  ]);

  const handleRootLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) {
      layoutSizeRef.current = { width, height };
    }
  }, []);

  const handleOldImageLoad = useCallback(() => {
    const resolve = oldLoadResolverRef.current;
    oldLoadResolverRef.current = null;
    resolve?.();
  }, []);

  const handleNewImageLoad = useCallback(() => {
    const resolve = newLoadResolverRef.current;
    newLoadResolverRef.current = null;
    resolve?.();
  }, []);

  const clipCircleStyle = useAnimatedStyle(() => {
    const r = revealRadius.value;
    const d = r * 2;
    return {
      opacity: clipOpacity.value,
      left: originX.value - r,
      top: originY.value - r,
      width: d,
      height: d,
      borderRadius: r,
    };
  });

  const innerAnchorStyle = useAnimatedStyle(() => {
    const r = revealRadius.value;
    return {
      transform: [
        { translateX: r - originX.value },
        { translateY: r - originY.value },
      ],
    };
  });

  const wavefrontRingStyle = useAnimatedStyle(() => {
    const r = revealRadius.value;
    const d = r * 2;
    const maxR = Math.max(maxRadiusShared.value, 1);
    const p = Math.min(Math.max(r / maxR, 0), 1);
    return {
      opacity: waveOpacity.value * interpolate(p, [0, 0.08, 0.72, 0.94, 1], [0.85, 0.72, 0.35, 0, 0]),
      borderColor: interpolateColor(
        targetDark.value,
        [0, 1],
        ['rgba(245, 158, 11, 0.78)', 'rgba(74, 222, 128, 0.78)']
      ),
      left: originX.value - r,
      top: originY.value - r,
      width: d,
      height: d,
      borderRadius: r,
    };
  });

  const outerWaveHaloStyle = useAnimatedStyle(() => {
    const r = revealRadius.value * 1.06;
    const d = r * 2;
    const maxR = Math.max(maxRadiusShared.value, 1);
    const p = Math.min(Math.max(revealRadius.value / maxR, 0), 1);
    return {
      opacity: waveOpacity.value * interpolate(p, [0, 0.12, 0.75, 1], [0.22, 0.16, 0.06, 0]),
      backgroundColor: interpolateColor(
        targetDark.value,
        [0, 1],
        ['rgba(245, 158, 11, 0.12)', 'rgba(74, 222, 128, 0.12)']
      ),
      left: originX.value - r,
      top: originY.value - r,
      width: d,
      height: d,
      borderRadius: r,
    };
  });

  const activeStage = reducedMotion ? null : revealStage;

  return (
    <View
      ref={overlayRootRef}
      collapsable={false}
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.rootContainer}
      onLayout={handleRootLayout}
    >
      {activeStage?.mode === 'snapshot' && activeStage.oldUri && (
        <Image
          fadeDuration={0}
          resizeMode="stretch"
          source={{ uri: activeStage.oldUri }}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: activeStage.width,
            height: activeStage.height,
            backgroundColor: 'transparent',
          }}
          onError={handleOldImageLoad}
          onLoad={handleOldImageLoad}
        />
      )}

      {activeStage?.mode === 'snapshot' && activeStage.newUri && (
        <Animated.View style={[styles.clipCircleContainer, clipCircleStyle]}>
          <Animated.View
            style={[
              styles.innerAnchor,
              { width: activeStage.width, height: activeStage.height },
              innerAnchorStyle,
            ]}
          >
            <Image
              fadeDuration={0}
              resizeMode="stretch"
              source={{ uri: activeStage.newUri }}
              style={{
                width: activeStage.width,
                height: activeStage.height,
                backgroundColor: 'transparent',
              }}
              onError={handleNewImageLoad}
              onLoad={handleNewImageLoad}
            />
          </Animated.View>
        </Animated.View>
      )}

      {activeStage?.mode === 'wave' && (
        <Animated.View style={[styles.waveHalo, outerWaveHaloStyle]} />
      )}

      {activeStage !== null && (
        <Animated.View style={[styles.wavefrontRing, wavefrontRingStyle]} />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  rootContainer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
    elevation: 9999,
    overflow: 'hidden',
  },
  clipCircleContainer: {
    position: 'absolute',
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  innerAnchor: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  waveHalo: {
    position: 'absolute',
  },
  wavefrontRing: {
    position: 'absolute',
    borderWidth: 1.75,
  },
});

export default ThemeTransitionOverlay;

package `fun`.upup.musicfree.audio

import androidx.media3.common.Player
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import org.junit.Assert.assertEquals
import org.junit.Test
import java.lang.reflect.Proxy

class MusicFreeForwardingPlayerTest {
    @Test
    fun `解码器尚无时长时会话使用已知时长，解码后以实际时长为准`() {
        val item = MediaItem.Builder().setMediaMetadata(
            MediaMetadata.Builder().setDurationMs(123000L).build(),
        ).build()
        var actualDuration = C.TIME_UNSET
        val raw = Proxy.newProxyInstance(Player::class.java.classLoader, arrayOf(Player::class.java)) { _, method, _ ->
            when (method.name) {
                "getDuration" -> actualDuration
                "getCurrentMediaItem" -> item
                "getMediaMetadata" -> item.mediaMetadata
                "isCurrentMediaItemSeekable", "isCurrentMediaItemLive" -> false
                else -> null
            }
        } as Player
        val session = MusicFreeForwardingPlayer(raw) {}
        assertEquals(123000L, session.duration)
        assertEquals(123000L, session.mediaMetadata.durationMs)
        assertEquals(true, session.isCurrentMediaItemSeekable)
        actualDuration = 123456L
        assertEquals(123456L, session.duration)
        assertEquals(123456L, session.currentMediaItem?.mediaMetadata?.durationMs)
    }

    private fun recordingPlayer(calls: MutableList<String>): Player =
        Proxy.newProxyInstance(Player::class.java.classLoader, arrayOf(Player::class.java)) { _, method, _ ->
            calls += method.name
            when (method.returnType) {
                java.lang.Boolean.TYPE -> false
                Integer.TYPE -> 0
                java.lang.Long.TYPE -> 0L
                java.lang.Float.TYPE -> 0f
                else -> null
            }
        } as Player

    @Test
    fun `外部点播失败窗口内拦截远程播放，本机命令照常执行`() {
        val calls = mutableListOf<String>()
        val remote = mutableListOf<String>()
        val player = MusicFreeForwardingPlayer(recordingPlayer(calls)) { remote += it }
        player.remotePlaybackGate = { false }

        player.play()
        assertEquals(0, calls.count { it == "play" })

        player.runLocalCommand { player.play() }
        assertEquals(1, calls.count { it == "play" })
        assertEquals(listOf(MusicFreeForwardingPlayer.CMD_PLAY), remote)

        // 本机命令结束后窗口照旧生效
        player.play()
        assertEquals(1, calls.count { it == "play" })
    }
}
